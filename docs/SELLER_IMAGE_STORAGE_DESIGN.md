# Seller Product Image Storage Design

Status: design proposal only. No storage provider has been selected or connected.

## Purpose

Storefront Studio currently reads a seller's selected photo into a browser-local data URL. That is suitable for a local preview, but it is not a public image URL and must never be sent to the listing API as if it were hosted. The marketplace listing repository currently accepts an HTTPS image URL.

This design defines the safe boundary needed before product photos can be published.

## User experience

1. A seller signs in on the verified TRAPA website origin.
2. The seller selects a JPG, PNG or WebP image.
3. The browser checks file size and declared media type for immediate feedback.
4. The seller explicitly chooses **Upload photo**. No photo is uploaded automatically on selection.
5. The server verifies the authenticated seller session and trusted website origin.
6. The server validates actual file bytes, size and image format, then stores the image under a server-generated, non-guessable object key.
7. The server returns a canonical HTTPS image URL and opaque image identifier.
8. The seller attaches that image to a draft listing. The listing API accepts only a server-issued image identifier or a URL proven to belong to TRAPA's configured image host.
9. The image is displayed publicly only when its listing is published.

## Security requirements

- Never accept arbitrary remote image URLs as a way to proxy or fetch third-party content. This avoids SSRF and uncontrolled external dependencies.
- Never trust the filename extension, browser MIME type or client-provided image dimensions. Inspect file signatures and decode images server-side where supported.
- Enforce a small upload limit (initial proposal: 2 MiB) and allow only JPEG, PNG and WebP. Reject SVG, HTML, animated formats and unknown content types in the first release.
- Generate object keys server-side. Do not use seller filenames, email addresses, business names or user IDs in public object paths.
- Require a valid seller session and exact configured TRAPA website origin for upload and delete operations.
- Keep storage credentials server-side. Do not expose bucket keys, secret access keys or signed upload credentials in public HTML or client logs.
- Serve images with the correct content type, X-Content-Type-Options: nosniff, and suitable cache headers only after successful validation.
- Use a dedicated image hostname or storage CDN domain. Do not serve uploaded files from the API application's executable origin.
- Apply rate limits and per-account storage quotas. Initial proposals: 10 MiB total pending uploads per account and no more than 20 new uploads per hour; tune after testing.
- Keep an ownership record linking each object to its seller, listing (when attached), byte size, media type, checksum, status and timestamps.
- Prevent one seller from attaching, replacing or deleting another seller's image.
- Delete orphaned pending uploads after a defined retention period (proposal: 24 hours), and remove images only through an owner-checked server operation.
- Do not store payment data, customer personal data or unrelated documents in the image bucket.

## API contract proposal

- POST /api/account/images: authenticated multipart upload; returns imageId, imageUrl, contentType and byteSize.
- DELETE /api/account/images/:imageId: owner-checked deletion; only for unattached or owner-controlled draft assets.
- Listing creation/update: accept imageId and resolve its URL server-side. Do not accept arbitrary image URLs from the browser.
- Public marketplace response: include the resolved image URL only for published listings and approved images.

The exact contract must be aligned with the chosen storage provider and database migration before implementation.

## Provider decision gates

Before choosing a provider, compare total monthly cost (storage, upload operations, image delivery and egress), country availability, HTTPS custom-domain support, server-side upload support from Railway, private object storage with controlled public delivery, lifecycle deletion, backup/export and privacy terms.

No bucket, storage account, paid plan or custom image domain should be created until the owner sees the price and explicitly approves any cost.

## Required tests

- Unauthenticated upload is rejected.
- Wrong website origin is rejected.
- Oversized files are rejected even if the client claims they are small.
- Spoofed MIME types and invalid image bytes are rejected.
- SVG/HTML and unsupported formats are rejected.
- Seller A cannot read, attach, replace or delete Seller B's image.
- Failed listing creation does not publish or expose an orphan image.
- Draft listing images are not returned by public catalogue endpoints.
- Published listing image URLs are HTTPS and belong to the configured TRAPA image host.
- Upload errors never reveal storage credentials or internal bucket paths.
- Retention cleanup removes expired unclaimed uploads without touching published assets.

## Release boundary

This document does not select a provider, create a bucket, add credentials, change the live website, alter production data or enable seller publishing. Implementation remains blocked until a provider and price are reviewed, a safe test environment exists, and the owner approves any paid service or production activation.

## Implementation notes from repository review (23 December 2026)

The current API is a Cloudflare Worker, not a Railway-hosted Node server. Its existing account routes already establish the pattern required for image mutations: an active account session, an exact configured website origin, and owner-scoped repository operations. The image route must follow those same controls and fail closed when the storage binding or database is absent.

### Storage direction under evaluation

Cloudflare R2 is the leading candidate because the API is already a Cloudflare Worker and can access an R2 bucket through a Worker binding. This is a candidate only, not a provider selection. Do not create a bucket, add a binding to production, enable public bucket access or incur a charge until the owner has reviewed the price and approved it.

R2 pricing needs a dated estimate: Cloudflare's published standard storage rate is scheduled to change for new pay-as-you-go signups from 1 January 2027. The estimate must include storage, request classes, image delivery and any image-processing service, not storage alone.

### Safer upload boundary

- Prefer a bounded raw binary request body with an explicit supported media type over base64-in-JSON or a large multipart form. Reject a declared Content-Length above the limit, and independently count streamed bytes so a missing or false Content-Length cannot bypass the limit.
- Do not treat a JPEG/PNG/WebP file signature as proof that the file is a safe, valid image. Signature checks are an initial filter only. Before public delivery, require successful decoding and re-encoding by a maintained image decoder/processing service, or keep the object private and unavailable to customers until that validation step exists.
- Reject SVG, GIF, animated WebP, HTML, archives and unknown formats in the first release. Strip metadata on re-encode where supported.
- Use a server-generated random object key and store a database record with owner ID, object key, media type, byte size, checksum, validation state, attached listing ID and timestamps. Never return the raw bucket key.
- Keep uploads private/quarantined by default. A public image response must resolve an approved image record associated with a published listing; knowing or guessing an object key must not expose a pending upload.
- Listing creation should accept an opaque image ID only. The server must verify ownership and approved status and resolve the canonical image URL itself. Do not trust a seller-supplied image URL.
- Rate-limit upload attempts and enforce per-account byte and count quotas. Delete abandoned pending objects only after a retention period and only after checking that they are not attached to a published listing.

### Database and rollout sequence

1. Add a migration for image ownership and validation state, with foreign keys and indexes; do not run it against production as part of this work.
2. Add repository functions for create, owner lookup, attach, approve, delete and cleanup. All mutations must be parameterized and owner-scoped.
3. Add the Worker upload/delete routes behind an optional R2 binding. Missing binding or migration must return a safe unavailable response; it must never fall back to browser-local data or arbitrary external URLs.
4. Change listing creation to accept an image ID and resolve only approved, owner-owned image records.
5. Add a controlled image-delivery route or verified image hostname with nosniff, correct content type and cache policy. Do not expose the bucket publicly as a shortcut.
6. Add mocked-storage tests for authentication, exact origin, streamed size limits, invalid/spoofed files, cross-account access, orphan cleanup and published-only delivery.
7. Run CI on the feature branch, then review the draft PR. A passing CI run is not permission to merge, migrate, configure a production bucket or deploy.

### Current blockers

Seller sign-in and publishing are not active. The existing GitHub Pages and Railway origins are on different registrable domains, so the current Lax session cookie is not a safe basis for cross-site seller API calls. A verified shared website/API domain is still required before end-to-end seller sign-in can be tested. The image feature must not be presented as available until seller authentication, storage, validation, listing attachment and public delivery have all passed tests.
