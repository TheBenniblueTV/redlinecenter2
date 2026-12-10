// LOCAL TESTS ONLY – stand-in for `upload` from @vercel/blob/client (browser side).
// Same call sequence as the real one: ask handleUploadUrl for a token, then send the file.
export async function upload(pathname, file, opts) {
  const r = await fetch(opts.handleUploadUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "blob.generate-client-token", payload: { pathname, callbackUrl: "", clientPayload: opts.clientPayload, multipart: !!opts.multipart } }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "token request failed");

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", "/dev/blob-put?pathname=" + encodeURIComponent(pathname));
    xhr.setRequestHeader("x-token", data.clientToken);
    xhr.upload.onprogress = (e) => opts.onUploadProgress?.({ loaded: e.loaded, total: e.total, percentage: (e.loaded / e.total) * 100 });
    xhr.onload = () => (xhr.status === 200 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error(xhr.responseText)));
    xhr.onerror = () => reject(new Error("network error"));
    opts.abortSignal?.addEventListener("abort", () => {
      xhr.abort();
      const e = new Error("aborted");
      e.name = "AbortError";
      reject(e);
    });
    xhr.send(file);
  });
}
