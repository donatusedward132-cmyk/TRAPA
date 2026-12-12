import { isIP } from "node:net";

// Railway's public HTTP edge overwrites X-Real-IP with the address it observes.
// Do not use X-Forwarded-For's first element: it is not a stable hop contract.
// A direct private-network caller can still supply this header, so every service
// sharing this Railway environment must be treated as trusted.
export function railwayClientIp(headers) {
  const value = headers?.["x-real-ip"];
  if (typeof value !== "string") return null;
  const candidate = value.trim();
  if (!candidate || candidate.includes(",") || isIP(candidate) === 0) return null;
  return candidate;
}

// The adapter must discard a caller-provided CF-Connecting-IP and populate it
// only from the validated Railway edge header.
export function applyRailwayClientIp(targetHeaders, incomingHeaders) {
  targetHeaders.delete("CF-Connecting-IP");
  const clientIp = railwayClientIp(incomingHeaders);
  if (clientIp) targetHeaders.set("CF-Connecting-IP", clientIp);
  return clientIp;
}
