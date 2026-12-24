const API_BASE = "https://trapa-api-production.up.railway.app";
const form = document.querySelector("#search-form");
const results = document.querySelector("#results");
const count = document.querySelector("#result-count");
const button = document.querySelector("#search-button");

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value != null) node.textContent = String(value);
  return node;
}

function safeHttpUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function formatPrice(amount, currency) {
  if (amount == null || currency == null) return "Contact seller for price";
  const value = Number(amount);
  if (!Number.isFinite(value) || !["ZAR", "USD", "EUR", "GBP"].includes(currency)) {
    return "Contact seller for price";
  }
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value);
  } catch {
    return currency + " " + value.toFixed(2);
  }
}

function listingCard(item) {
  const card = element("article", "listing");
  card.append(element("span", "type", item.listing_type === "service" ? "Service" : "Product"));
  card.append(element("h2", "", item.title || "Untitled listing"));
  card.append(element("div", "business", item.business_name || "Business"));
  const place = [item.city, item.region, item.country_code].filter(Boolean).join(", ");
  if (place) card.append(element("div", "location", place));
  if (item.description) card.append(element("p", "description", item.description));
  card.append(element("div", "price", formatPrice(item.price_amount, item.currency)));

  const actions = element("div", "actions");
  const website = safeHttpUrl(item.website_url);
  if (website) {
    const link = element("a", "", "Visit business website");
    link.href = website;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    actions.append(link);
  }
  if (typeof item.public_email === "string" && item.public_email.length <= 254) {
    const email = element("a", "", "Email seller");
    email.href = "mailto:" + item.public_email;
    actions.append(email);
  }
  if (typeof item.public_phone === "string" && /^[+0-9() .-]{5,40}$/.test(item.public_phone)) {
    const phone = element("a", "", "Call seller");
    phone.href = "tel:" + item.public_phone.replace(/[^+0-9]/g, "");
    actions.append(phone);
  }
  if (actions.childElementCount) card.append(actions);
  return card;
}

function showNotice(title, detail) {
  results.replaceChildren();
  const notice = element("div", "notice");
  notice.append(element("strong", "", title));
  notice.append(document.createTextNode(detail));
  results.append(notice);
}

async function search() {
  const params = new URLSearchParams();
  const q = form.elements.q.value.trim();
  const country = form.elements.country.value.trim().toUpperCase();
  const category = form.elements.category.value.trim();
  const type = form.elements.type.value;
  if (q) params.set("q", q);
  if (country) params.set("country", country);
  if (category) params.set("category", category);
  if (type) params.set("type", type);
  params.set("limit", "30");

  button.disabled = true;
  button.textContent = "Searching...";
  count.textContent = "Searching...";
  showNotice("Searching TRAPA", "Looking for published business listings.");
  try {
    const response = await fetch(API_BASE + "/api/marketplace/search?" + params.toString(), {
      method: "GET",
      headers: { "Accept": "application/json" },
      credentials: "omit"
    });
    if (!response.ok) throw new Error("Marketplace service unavailable");
    const data = await response.json();
    if (!data || !Array.isArray(data.items)) throw new Error("Unexpected marketplace response");
    results.replaceChildren();
    count.textContent = data.count + (data.count === 1 ? " listing found" : " listings found");
    if (!data.items.length) {
      showNotice("No listings found yet", "Try a different search. TRAPA will show businesses when approved listings are available.");
      return;
    }
    for (const item of data.items) results.append(listingCard(item));
  } catch {
    count.textContent = "Marketplace not ready";
    showNotice("Business search is not available yet", "The marketplace service is still being prepared. Please try again later.");
  } finally {
    button.disabled = false;
    button.textContent = "Search TRAPA";
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  search();
});

search();
