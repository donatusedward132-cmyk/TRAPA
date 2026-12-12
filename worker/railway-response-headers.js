// Node's Headers.entries() may combine Set-Cookie values. Preserve each
// cookie as a separate array entry for Node's HTTP response writer.
export function responseHeadersForNode(response) {
  const headers = Object.fromEntries(response.headers.entries());
  const cookies = response.headers.getSetCookie?.();
  if (Array.isArray(cookies) && cookies.length > 0) {
    headers["Set-Cookie"] = cookies;
  }
  return headers;
}
