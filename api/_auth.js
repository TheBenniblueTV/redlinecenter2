// Admin login for the upload page. There is no user database: one shared admin password.
//   Normal case: api/_password.js holds a PBKDF2 hash of the password (created by Passwort-aendern.ps1).
//   Optional:    the Vercel env var ADMIN_PASSWORD (at least 12 characters) overrides the file.
// Session tokens are signed with a secret that is never in the code: SESSION_SECRET or, by default,
// BLOB_READ_WRITE_TOKEN (exists anyway once the Blob store is connected).
import { createHmac, pbkdf2, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { ADMIN_PASSWORD_HASH } from "./_password.js";

const TOKEN_HOURS = 12;
const pbkdf2Async = promisify(pbkdf2);

function envPassword() {
  const pw = process.env.ADMIN_PASSWORD || "";
  return pw.length >= 12 ? pw : "";
}

function parsedHash() {
  const m = /^pbkdf2-sha256\$(\d+)\$([A-Za-z0-9+/=]+)\$([A-Za-z0-9+/=]+)$/.exec(ADMIN_PASSWORD_HASH || "");
  return m ? { iterations: Number(m[1]), salt: Buffer.from(m[2], "base64"), hash: Buffer.from(m[3], "base64") } : null;
}

function signingKey() {
  const base = process.env.SESSION_SECRET || process.env.BLOB_READ_WRITE_TOKEN || "";
  if (!base) return null;
  // Includes the password (hash), so changing the password logs everyone out.
  return `${base}:${envPassword() || ADMIN_PASSWORD_HASH}`;
}

const sign = (data, key) => createHmac("sha256", key).update(data).digest("base64url");

function safeEqual(a, b) {
  const x = Buffer.isBuffer(a) ? a : Buffer.from(String(a));
  const y = Buffer.isBuffer(b) ? b : Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

async function passwordMatches(password) {
  if (!password) return false;
  const env = envPassword();
  if (env) return safeEqual(password, env);
  const h = parsedHash();
  if (!h) return false;
  const derived = await pbkdf2Async(Buffer.from(password, "utf8"), h.salt, h.iterations, h.hash.length, "sha256");
  return safeEqual(derived, h.hash);
}

/** Admin area usable? (password configured and a signing secret available) */
export function adminConfigured() {
  return Boolean((envPassword() || parsedHash()) && signingKey());
}

/** Returns a signed session token, or null if the password is wrong. */
export async function login(password) {
  const key = signingKey();
  if (!key || !(await passwordMatches(String(password || "")))) {
    await new Promise((r) => setTimeout(r, 800)); // slows down password guessing
    return null;
  }
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + TOKEN_HOURS * 3600_000 })).toString("base64url");
  return `${payload}.${sign(payload, key)}`;
}

export function verifyToken(token) {
  const key = signingKey();
  if (!key || typeof token !== "string") return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !safeEqual(sig, sign(payload, key))) return false;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString()).exp > Date.now();
  } catch {
    return false;
  }
}

export function bearer(req) {
  const h = req.headers.authorization || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}
