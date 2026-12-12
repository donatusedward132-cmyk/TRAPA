import { createServer } from "node:http";
import app from "./index.js";
import { responseHeadersForNode } from "./railway-response-headers.js";
import { applyRailwayClientIp } from "./railway-client-ip.js";
import { railwayDatabaseTls } from "./railway-db-tls.js";
import pg from "pg";
const { Pool } = pg;
const databaseTls = railwayDatabaseTls(process.env.TRAPA_DB_CA_CERT);
const databasePool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, ssl: databaseTls.ssl, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 }) : null;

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
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || "",
  OPENAI_MODEL: process.env.OPENAI_MODEL || "",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  GROQ_API_KEY: process.env.GROQ_API_KEY || "",
  GROQ_MODEL: process.env.GROQ_MODEL || "openai/gpt-oss-20b",
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-2.5-flash-lite",
  GITHUB_CLIENT_ID: process.env.GITHUB_CLIENT_ID || "",
  GITHUB_CLIENT_SECRET: process.env.GITHUB_CLIENT_SECRET || "",
  TRAPA_FOUNDER_GITHUB_LOGIN: process.env.TRAPA_FOUNDER_GITHUB_LOGIN || "",
  TRAPA_SESSION_SECRET: process.env.TRAPA_SESSION_SECRET || "",
  TRAPA_RATE_LIMITER: limiter,
  TRAPA_DB_POOL: databasePool
};

const server = createServer(async (incoming, outgoing) => {
  try {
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
    // Railway's public edge overwrites X-Real-IP. Do not derive client identity
    // from X-Forwarded-For, whose hop count/ordering is not a stable contract.
    // Replace any caller-supplied CF-Connecting-IP rather than trusting it.
    applyRailwayClientIp(headers, incoming.headers);

    // Railway supplies the original public host and protocol through forwarded headers.
    // Preserve them so OAuth redirect_uri points to the deployed HTTPS callback,
    // rather than the internal http://localhost adapter URL.
    const forwardedHost = incoming.headers["x-forwarded-host"] || incoming.headers.host || "localhost";
    const forwardedProto = incoming.headers["x-forwarded-proto"] || "https";
    const publicHost = String(Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost).split(",")[0].trim();
    const publicProto = String(Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto).split(",")[0].trim();
    const requestUrl = new URL(incoming.url || "/", `${publicProto}://${publicHost}`);

    const request = new Request(requestUrl, {
      method: incoming.method,
      headers,
      body: ["GET", "HEAD"].includes(incoming.method || "GET") ? undefined : body
    });
    const response = await app.fetch(request, env);
    const responseHeaders = responseHeadersForNode(response);
    outgoing.writeHead(response.status, responseHeaders);
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500, { "Content-Type": "application/json" });
    outgoing.end(JSON.stringify({ error: "Internal server error." }));
  }
});

const port = Number(process.env.PORT || 3000);
server.listen(port, "0.0.0.0", () => {
  // Log only presence flags; never print credential values.
  console.log("TRAPA AI environment check", {
    databaseCaConfigured: databaseTls.configured,
    openaiKeyPresent: Boolean(process.env.OPENAI_API_KEY),
    openaiModelPresent: Boolean(process.env.OPENAI_MODEL),
    geminiKeyPresent: Boolean(process.env.GEMINI_API_KEY),
    groqKeyPresent: Boolean(process.env.GROQ_API_KEY),
    geminiModelPresent: Boolean(process.env.GEMINI_MODEL || "gemini-2.5-flash-lite")
  });
  console.log(`TRAPA API listening on port ${port}`);
});
