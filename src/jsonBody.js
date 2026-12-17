// A response's JSON, or null when there is none (0254): a non-2xx status, a body that is not JSON by its
// content type (a static server answering /api/* with the HTML page, status 200) or does not parse. Never throws
// and never logs, so a misroute degrades to "no data" (the weather stays labelled scenario, photoreal stays off).
export async function jsonBody(res) {
  if (!res?.ok || !/json/i.test(res.headers.get('content-type') || '')) return null;
  return res.json().catch(() => null);
}

// fetch + jsonBody; a request that never arrives (offline) is null too.
export const fetchJson = (url, opts, f = fetch) => f(url, opts).then(jsonBody, () => null);
