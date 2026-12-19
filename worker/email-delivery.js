const RESEND_ENDPOINT = "https://api.resend.com/emails";

export async function sendSignInEmail({
  apiKey,
  from,
  to,
  signInUrl,
  fetchImpl = fetch
}) {
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    throw new Error("Email delivery is not configured");
  }
  if (typeof from !== "string" || !from.trim() || from.length > 254) {
    throw new Error("Email sender is not configured");
  }
  if (typeof to !== "string" || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(to)) {
    throw new TypeError("Invalid recipient email");
  }

  let link;
  try {
    link = new URL(signInUrl);
  } catch {
    throw new TypeError("Invalid sign-in URL");
  }
  if (link.protocol !== "https:" || link.username || link.password) {
    throw new TypeError("Sign-in URL must use HTTPS");
  }

  const response = await fetchImpl(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey.trim()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: from.trim(),
      to: [to.trim().toLowerCase()],
      subject: "Your TRAPA sign-in link",
      text: [
        "Use the secure link below to sign in to TRAPA.",
        "",
        link.toString(),
        "",
        "This link expires shortly and can only be used once.",
        "If you did not request it, you can ignore this email."
      ].join("\\n")
    })
  });

  if (!response.ok) {
    // Do not expose provider response bodies, which may contain account details.
    throw new Error("Sign-in email could not be delivered");
  }

  return { sent: true };
}
