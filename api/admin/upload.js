// POST /api/admin/upload — hands out a short-lived upload token so the browser can send the (large) file
// straight to Vercel Blob. Vercel functions only accept 4.5 MB per request, installers are much bigger.
// The admin session token travels in clientPayload and is checked before any upload is allowed.
import { verifyToken } from "../_auth.js";
import { MAX_FILE_BYTES, blobClientSdk, parseReleasePath, readIndex, readJson, sendJson } from "../_store.js";

export default async function handler(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { detail: "Method not allowed" });
  try {
    const { handleUpload } = await blobClientSdk();
    const body = await readJson(req);
    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let payload = {};
        try {
          payload = JSON.parse(clientPayload || "{}");
        } catch {}
        if (!verifyToken(payload.token)) throw new Error("Not logged in or session expired");
        const target = parseReleasePath(pathname);
        if (!target) throw new Error("Invalid file name or version");
        const items = await readIndex();
        if (items.some((r) => r.kind === target.kind && r.version === target.version))
          throw new Error(`Version ${target.version} already exists`);
        return {
          maximumSizeInBytes: MAX_FILE_BYTES,
          addRandomSuffix: false,
          allowOverwrite: true, // a previously aborted upload of the same version may be replaced
        };
      },
    });
    sendJson(res, 200, jsonResponse);
  } catch (err) {
    sendJson(res, 400, { error: err?.message || "Upload not allowed", detail: err?.message || "Upload not allowed" });
  }
}
