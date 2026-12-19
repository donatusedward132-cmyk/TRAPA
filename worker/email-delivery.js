const RESEND_ENDPOINT = "https://api.resend.com/emails";

function validateEmailConfiguration({ apiKey, from, to }) {
  if (typeof apiKey !== "string" || !apiKey.trim()) throw new Error("Email delivery is not configured");
  if (typeof from !== "string" || !from.trim() || from.length > 254) throw new Error("Email sender is not configured");
  if (typeof to !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new TypeError("Invalid recipient email");
}

async function sendResendEmail({ apiKey, from, to, subject, text, fetchImpl = fetch }) {
  validateEmailConfiguration({ apiKey, from, to });
  const response = await fetchImpl(RESEND_ENDPOINT, {
    method: "POST",
    headers: { Authorization: "Bearer " + apiKey.trim(), "Content-Type": "application/json" },
    body: JSON.stringify({ from: from.trim(), to: [to.trim().toLowerCase()], subject, text })
  });
  if (!response.ok) throw new Error("Email could not be delivered");
  return { sent: true };
}

export async function sendSignInEmail({ apiKey, from, to, signInUrl, fetchImpl = fetch }) {
  let link;
  try { link = new URL(signInUrl); } catch { throw new TypeError("Invalid sign-in URL"); }
  if (link.protocol !== "https:" || link.username || link.password) throw new TypeError("Sign-in URL must use HTTPS");
  try {
    return await sendResendEmail({
      apiKey, from, to, fetchImpl,
      subject: "Your TRAPA sign-in link",
      text: [
        "Use the secure link below to sign in to TRAPA.",
        "",
        link.toString(),
        "",
        "This link expires shortly and can only be used once.",
        "If you did not request it, you can ignore this email."
      ].join("\n")
    });
  } catch (error) {
    if (error instanceof TypeError || error.message === "Email delivery is not configured" || error.message === "Email sender is not configured") throw error;
    throw new Error("Sign-in email could not be delivered");
  }
}

export async function sendDigitalProductDeliveryEmail({ apiKey, from, to, downloadUrl, fetchImpl = fetch }) {
  let link;
  try { link = new URL(downloadUrl); } catch { throw new TypeError("Invalid download URL"); }
  if (link.protocol !== "https:" || link.username || link.password ||
      link.pathname !== "/api/digital-products/business-starter-kit/download" ||
      !link.searchParams.get("token")) {
    throw new TypeError("Download URL must use the secure TRAPA download endpoint");
  }
  try {
    return await sendResendEmail({
      apiKey, from, to, fetchImpl,
      subject: "Your TRAPA Business Starter Kit download",
      text: [
        "Thank you for your purchase of the TRAPA Business Starter Kit.",
        "",
        "Use this private download link:",
        link.toString(),
        "",
        "The link expires in 30 minutes and can be used once.",
        "Do not forward this email or share the link.",
        "If you did not make this purchase, contact TRAPA support."
      ].join("\n")
    });
  } catch (error) {
    if (error instanceof TypeError || error.message === "Email delivery is not configured" || error.message === "Email sender is not configured") throw error;
    throw new Error("Digital product delivery email could not be delivered");
  }
}
