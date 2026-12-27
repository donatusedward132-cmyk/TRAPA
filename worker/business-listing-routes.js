import { findActiveAccountSession } from "./account-repository.js";
import { readSessionCookie } from "./account-security.js";
import {
  createBusinessListing,
  listOwnerBusinessListings,
  listActiveBusinessCategories,
  searchPublishedBusinessListings,
  submitBusinessListing,
  updateBusinessListing
} from "./business-listings.js";

const MAX_BODY_BYTES = 12000;

function reply(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": origin || "null",
      "Access-Control-Allow-Credentials": "true",
      "Vary": "Origin"
    }
  });
}

async function readBody(request) {
  const mediaType = (request.headers.get("Content-Type") || "").split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") throw Object.assign(new Error("Send listing details as JSON."), { status: 415 });
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY_BYTES) throw Object.assign(new Error("Request is too large."), { status: 413 });
  const reader = request.body?.getReader();
  if (!reader) throw Object.assign(new Error("Listing details are required."), { status: 400 });
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      throw Object.assign(new Error("Request is too large."), { status: 413 });
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid object");
    return parsed;
  } catch {
    throw Object.assign(new Error("Send valid JSON listing details."), { status: 400 });
  }
}

export async function handleBusinessListingRequest(request, env, options = {}) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin") || "";
  const isPublicSearch = url.pathname === "/api/marketplace/businesses" && request.method === "GET";
  const isPublicCategories = url.pathname === "/api/marketplace/categories" && request.method === "GET";
  const isSellerRoute = url.pathname === "/api/seller/listings" || /^\/api\/seller\/listings\/\d+(?:\/submit)?$/.test(url.pathname);
  if (!isPublicSearch && !isPublicCategories && !isSellerRoute) return null;

  if (origin && options.allowedOrigins && !options.allowedOrigins.has(origin)) {
    return reply({ error: "Origin not allowed." }, 403, "null");
  }
  if (!env.TRAPA_DB_POOL) return reply({ error: "Marketplace database is not connected." }, 503, origin);

  if (isPublicCategories) {
    try {
      const categories = await listActiveBusinessCategories(env.TRAPA_DB_POOL);
      return reply({ categories }, 200, origin);
    } catch {
      return reply({ error: "Marketplace categories are temporarily unavailable." }, 503, origin);
    }
  }

  if (isPublicSearch) {
    if (request.method !== "GET") return reply({ error: "Method not allowed." }, 405, origin);
    try {
      const rows = await searchPublishedBusinessListings(env.TRAPA_DB_POOL, {
        query: url.searchParams.get("q") || "",
        countryCode: url.searchParams.get("country") || null,
        categoryId: url.searchParams.get("category") || null,
        limit: url.searchParams.get("limit") || 20
      });
      return reply({ businesses: rows }, 200, origin);
    } catch (error) {
      if (error instanceof TypeError || error instanceof RangeError) return reply({ error: error.message }, 400, origin);
      return reply({ error: "Marketplace search is temporarily unavailable." }, 503, origin);
    }
  }

  if (!["GET", "POST", "PATCH"].includes(request.method)) return reply({ error: "Method not allowed." }, 405, origin);
  if (request.method !== "GET" && (!origin || (options.allowedOrigins && !options.allowedOrigins.has(origin)))) {
    return reply({ error: "A trusted website origin is required for listing changes." }, 403, origin);
  }

  let account;
  try {
    const token = readSessionCookie(request.headers.get("Cookie") || "");
    if (!token) return reply({ error: "Seller sign-in required." }, 401, origin);
    account = options.resolveSession
      ? await options.resolveSession(env.TRAPA_DB_POOL, token)
      : await findActiveAccountSession(env.TRAPA_DB_POOL, token);
  } catch {
    return reply({ error: "Seller sign-in could not be verified." }, 503, origin);
  }
  if (!account?.userId) return reply({ error: "Seller sign-in required." }, 401, origin);

  try {
    if (url.pathname === "/api/seller/listings" && request.method === "GET") {
      const listings = await listOwnerBusinessListings(env.TRAPA_DB_POOL, account.userId);
      return reply({ listings }, 200, origin);
    }
    if (url.pathname === "/api/seller/listings" && request.method === "POST") {
      const body = await readBody(request);
      const listing = await createBusinessListing(env.TRAPA_DB_POOL, account.userId, body);
      return reply({ listing }, 201, origin);
    }
    const submitMatch = url.pathname.match(/^\/api\/seller\/listings\/(\d+)\/submit$/);
    if (submitMatch && request.method === "POST") {
      const listing = await submitBusinessListing(env.TRAPA_DB_POOL, account.userId, submitMatch[1]);
      return listing ? reply({ listing }, 200, origin) : reply({ error: "Listing not found or not ready for submission." }, 404, origin);
    }
    const editMatch = url.pathname.match(/^\/api\/seller\/listings\/(\d+)$/);
    if (editMatch && request.method === "PATCH") {
      const body = await readBody(request);
      const listing = await updateBusinessListing(env.TRAPA_DB_POOL, account.userId, editMatch[1], body);
      return listing ? reply({ listing }, 200, origin) : reply({ error: "Listing not found or cannot be edited in its current state." }, 404, origin);
    }
    return reply({ error: "Method not allowed." }, 405, origin);
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return reply({ error: error.message }, 400, origin);
    return reply({ error: "The listing request could not be completed." }, 503, origin);
  }
}
