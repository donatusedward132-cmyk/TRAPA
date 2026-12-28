import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import app from "./index.js";
import pg from "pg";
const { Pool } = pg;
const databasePool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 }) : null;

// This in-process limiter is a lightweight single-replica safeguard, not a
// substitute for a shared production rate-limit service.
const hits = new Map();
const RATE_WINDOW_MS = 60_000;
const MAX_RATE_KEYS = 10_000;
const limiter = {
  async limit({ key }) {
    const now = Date.now();
    let record = hits.get(key);

    if (!record || now - record.startedAt >= RATE_WINDOW_MS) {
      hits.set(key, { startedAt: now, count: 1 });
      record = hits.get(key);
    } else {
      record.count += 1;
    }

    // Bound memory use if many distinct client IPs reach the service.
    if (hits.size > MAX_RATE_KEYS) {
      for (const [storedKey, storedRecord] of hits) {
        if (now - storedRecord.startedAt >= RATE_WINDOW_MS) hits.delete(storedKey);
        if (hits.size <= MAX_RATE_KEYS) break;
      }
      while (hits.size > MAX_RATE_KEYS) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey === undefined) break;
        hits.delete(oldestKey);
      }
    }

    return { success: record.count <= 5 };
  }
};

const env = {
  GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID || "",
  GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET || "",
  TRAPA_FOUNDER_GITHUB_LOGIN: process.env.TRAPA_FOUNDER_GITHUB_LOGIN || "",
  TRAPA_SESSION_SECRET: process.env.TRAPA_SESSION_SECRET || "",
  TRAPA_RATE_LIMITER: limiter,
  TRAPA_DB_POOL: databasePool
};


const publicRoot = path.resolve(fileURLToPath(new URL("./public/", import.meta.url)));
const publicFiles = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ["/icon.svg", ["icon.svg", "image/svg+xml"]],
  ["/manifest.webmanifest", ["manifest.webmanifest", "application/manifest+json"]],
  ["/sw.js", ["sw.js", "text/javascript; charset=utf-8"]],
  ["/robots.txt", ["robots.txt", "text/plain; charset=utf-8"]],
  ["/sitemap.xml", ["sitemap.xml", "application/xml"]]
]);

async function servePublicFile(request, response) {
  if (!["GET", "HEAD"].includes(request.method || "GET")) return false;
  const entry = publicFiles.get(new URL(request.url).pathname);
  if (!entry) return false;
  const [filename, contentType] = entry;
  try {
    const body = await readFile(path.join(publicRoot, filename));
    response.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": filename === "index.html" ? "no-cache" : "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin"
    });
    response.end(request.method === "HEAD" ? undefined : body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
  return true;
}

const server = createServer(async (incoming, outgoing) => {
  try {
    const forwardedHost = incoming.headers["x-forwarded-host"] || incoming.headers.host || "localhost";
    const forwardedProto = incoming.headers["x-forwarded-proto"] || "https";
    const publicHost = String(Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost).split(",")[0].trim();
    const publicProto = String(Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto).split(",")[0].trim();
    const publicUrl = new URL(incoming.url || "/", `${publicProto}://${publicHost}`);
    if (await servePublicFile({ method: incoming.method, url: publicUrl }, outgoing)) return;

    const chunks = [];
    let size = 0;
    for await (const chunk of incoming) {
      size += chunk.length;
      if (size > 12_000) {
        outgoing.writeHead(413, { "Content-Type": "application/json" });
        outgoing.end(JSON.stringify({ error: "Request is too large." }));
        return;
      }
      chunks.push(chunk);
    }
    const body = size ? Buffer.concat(chunks) : undefined;
    const headers = new Headers();
    for (const [key, value] of Object.entries(incoming.headers)) {
      if (Array.isArray(value)) headers.set(key, value.join(", "));
      else if (value !== undefined) headers.set(key, value);
    }
    // Railway supplies the original public host and protocol through forwarded headers.
    // Preserve them so OAuth redirect_uri points to the deployed HTTPS callback,
    // rather than the internal http://localhost adapter URL.
    const forwardedFor = incoming.headers["x-forwarded-for"];
    const clientIp = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;
    if (clientIp) headers.set("CF-Connecting-IP", String(clientIp).split(",")[0].trim());

    const requestUrl = publicUrl;

    const request = new Request(requestUrl, {
      method: incoming.method,
      headers,
      body: ["GET", "HEAD"].includes(incoming.method || "GET") ? undefined : body
    });
    const response = await app.fetch(request, env);
    const responseHeaders = Object.fromEntries(response.headers.entries());
    outgoing.writeHead(response.status, responseHeaders);
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500, { "Content-Type": "application/json" });
    outgoing.end(JSON.stringify({ error: "Internal server error." }));
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, "0.0.0.0", () => {
  console.log(`TRAPA API listening on port ${port}`);
});
