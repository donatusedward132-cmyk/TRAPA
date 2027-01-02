const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTROL = /[\u0000-\u001f\u007f]/g;

function text(value, max) {
  return typeof value === "string" ? value.trim().replace(CONTROL, "").slice(0, max) : "";
}

export function validateSellerApplication(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Submit valid business details.");
  const application = {
    businessName: text(input.businessName, 160),
    email: text(input.email, 254).toLowerCase(),
    countryCode: typeof input.countryCode === "string" ? input.countryCode.trim().toUpperCase() : "",
    city: text(input.city, 80),
    category: text(input.category, 80),
    websiteUrl: text(input.websiteUrl, 2048),
    description: text(input.description, 2000),
    consent: input.consent === true
  };
  if (application.businessName.length < 2) throw new TypeError("Business name must be at least 2 characters.");
  if (!EMAIL.test(application.email)) throw new TypeError("Enter a valid contact email address.");
  if (!/^[A-Z]{2}$/.test(application.countryCode)) throw new TypeError("Choose a valid two-letter country code.");
  if (application.city.length < 2) throw new TypeError("Enter a city or town.");
  if (application.category.length < 2) throw new TypeError("Enter your business category.");
  if (application.websiteUrl) {
    let url;
    try { url = new URL(application.websiteUrl); } catch { throw new TypeError("Enter a valid website URL."); }
    if (!["http:", "https:"].includes(url.protocol)) throw new TypeError("Website must start with http:// or https://.");
    application.websiteUrl = url.href;
  }
  if (application.description.length < 20) throw new TypeError("Describe your business in at least 20 characters.");
  if (!application.consent) throw new TypeError("Consent is required before TRAPA can review this application.");
  delete application.consent;
  return application;
}

export async function createSellerApplication(pool, application) {
  if (!pool || typeof pool.query !== "function") throw new Error("Seller application storage is unavailable.");
  const result = await pool.query(
    "INSERT INTO trapa_seller_applications " +
    "(business_name, contact_email, country_code, city, category, website_url, description) " +
    "VALUES ($1, $2, $3, $4, $5, $6, $7) " +
    "RETURNING id, application_status, created_at",
    [application.businessName, application.email, application.countryCode, application.city,
      application.category, application.websiteUrl || null, application.description]
  );
  if (!result.rows?.[0]) throw new Error("Seller application was not saved.");
  return result.rows[0];
}
