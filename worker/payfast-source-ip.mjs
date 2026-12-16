import { isIP } from "node:net";

// PayFast's published ITN sender ranges from its developer documentation.
// Re-check the official documentation before each production release.
export const PAYFAST_SOURCE_RANGES = Object.freeze([
  "197.97.145.144/28",
  "41.74.179.192/27",
  "102.216.36.0/28",
  "102.216.36.128/28",
  "144.126.193.139/32"
]);

function ipv4ToBigInt(address) {
  if (typeof address !== "string" || isIP(address) !== 4) return null;
  return address.split(".").reduce((value, octet) => (value << 8n) | BigInt(Number(octet)), 0n);
}

function parseRange(range) {
  const [address, prefixText] = range.split("/");
  const network = ipv4ToBigInt(address);
  const prefix = Number(prefixText);
  if (network === null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    throw new TypeError("Invalid PayFast source range configuration");
  }
  const mask = prefix === 0 ? 0n : ((0xffffffffn << BigInt(32 - prefix)) & 0xffffffffn);
  return { network: network & mask, mask };
}

const parsedRanges = PAYFAST_SOURCE_RANGES.map(parseRange);

export function isPayFastSourceIp(address) {
  const candidate = ipv4ToBigInt(address);
  if (candidate === null) return false;
  return parsedRanges.some(({ network, mask }) => (candidate & mask) === network);
}
