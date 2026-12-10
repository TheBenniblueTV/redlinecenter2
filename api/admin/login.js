// GET  /api/admin/login → { configured }   (is ADMIN_PASSWORD set?)
// POST /api/admin/login { password } → { token }
import { adminConfigured, login } from "../_auth.js";
import { readJson, sendJson } from "../_store.js";

export default async function handler(req, res) {
  if (req.method === "GET") return sendJson(res, 200, { configured: adminConfigured() });
  if (req.method !== "POST") return sendJson(res, 405, { detail: "Method not allowed" });
  if (!adminConfigured())
    return sendJson(res, 503, { detail: "Admin login not ready: connect the Blob store (BLOB_READ_WRITE_TOKEN) and set a password with Passwort-aendern.ps1" });
  let body;
  try {
    body = await readJson(req);
  } catch {
    return sendJson(res, 400, { detail: "Invalid request" });
  }
  const token = await login(String(body.password || ""));
  if (!token) return sendJson(res, 401, { detail: "Wrong password" });
  sendJson(res, 200, { token });
}
