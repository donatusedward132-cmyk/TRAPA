import { isIP } from "node:net";

// Railway's public edge documents X-Real-IP as the client address.
// Never derive a trusted client IP from X-Forwarded-For or an incoming
// CF-Connecting-IP header: both can be supplied by callers or intermediaries.
export function applyRailwayClientIp(headers, incomingHeaders) {
  headers.delete("CF-Connecting-IP");

  const raw = incomingHeaders?.["x-real-ip"];
  if (typeof raw !== "string") return null;

  const candidate = raw.trim();
  if (!candidate || candidate.includes(",") || isIP(candidate) === 0) return null;

  headers.set("CF-Connecting-IP", candidate);
  return candidate;
}
