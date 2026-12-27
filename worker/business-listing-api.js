import { findActiveAccountSession } from "./account-repository.js";
import { readSessionCookie } from "./account-security.js";
import {
  createBusinessDraft,
  updateBusinessDraft,
  listSellerBusinesses,
  searchPublishedBusinesses,
  submitBusinessDraft,
  listActiveBusinessCategories
} from "./business-listing-repository.js";

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

async function readJson(request) {
  const type = (request.headers.get("Content-Type") || "").split(";", 1)[0].trim().toLowerCase();
  if (type !== "application/json") throw Object.assign(new Error("Send the details as JSON."), { status: 415 });
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > 12000) throw Object.assign(new Error("Request is too large."), { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) throw Object.assign(new Error("Request details are missing."), { status: 400 });
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 12000) {
      await reader.cancel();
      throw Object.assign(new Error("Request is too large."), { status: 413 });
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw Object.assign(new Error("Send valid JSON details."), { status: 400 }); }
}

export async function handleBusinessListingRequest(request, env, dependencies = {}) {
  const url = new URL(request.url);
  const path = url.pathname;
  const isSearch = path === "/api/businesses/search" && request.method === "GET";
  const isCategories = path === "/api/businesses/categories" && request.method === "GET";
  const isSellerCollection = path === "/api/seller/businesses";
  const submitMatch = path.match(/^\/api\/seller\/businesses\/([1-9][0-9]*)\/submit$/);
  const editMatch = path.match(/^\/api\/seller\/businesses\/([1-9][0-9]*)$/);
  if (!isSearch && !isCategories && !isSellerCollection && !submitMatch && !editMatch) return null;

  if (!env.TRAPA_DB_POOL) return response({ error: "Business listings are not available yet." }, 503);

  try {
    if (isCategories) {
      const categories = await listActiveBusinessCategories(env.TRAPA_DB_POOL);
      return response({ categories });
    }

    if (isSearch) {
      const results = await searchPublishedBusinesses(env.TRAPA_DB_POOL, {
        query: url.searchParams.get("q") || "",
        countryCode: url.searchParams.get("country") || "",
        categorySlug: url.searchParams.get("category") || "",
        limit: Number(url.searchParams.get("limit") || 20)
      });
      return response({ businesses: results });
    }

    const token = readSessionCookie(request.headers.get("Cookie") || "");
    const lookup = dependencies.findSession || findActiveAccountSession;
    const session = token ? await lookup(env.TRAPA_DB_POOL, token) : null;
    if (!session?.userId) return response({ error: "Sign in as a seller to manage business listings." }, 401);

    if (path === "/api/seller/businesses" && request.method === "GET") {
      const businesses = await listSellerBusinesses(env.TRAPA_DB_POOL, session.userId);
      return response({ businesses });
    }
    if (path === "/api/seller/businesses" && request.method === "POST") {
      const input = await readJson(request);
      const business = await createBusinessDraft(env.TRAPA_DB_POOL, session.userId, input);
      return response({ business }, 201);
    }
    if (editMatch && request.method === "PUT") {
      const input = await readJson(request);
      const business = await updateBusinessDraft(env.TRAPA_DB_POOL, session.userId, editMatch[1], input);
      if (!business) return response({ error: "Draft not found, already submitted, or it does not belong to this seller." }, 404);
      return response({ business });
    }
    if (submitMatch && request.method === "POST") {
      const business = await submitBusinessDraft(env.TRAPA_DB_POOL, session.userId, submitMatch[1]);
      if (!business) return response({ error: "Draft not found or it does not belong to this seller." }, 404);
      return response({ business });
    }
    return response({ error: "Method not allowed." }, 405);
  } catch (error) {
    const status = Number.isInteger(error?.status) ? error.status
      : error instanceof TypeError || error instanceof RangeError ? 400 : 503;
    return response({ error: status === 503 ? "TRAPA could not complete the listing request." : error.message }, status);
  }
}
