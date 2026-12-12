// Railway's postgres-ssl image exposes a public root CA certificate.
// Supplying TRAPA_DB_CA_CERT enables Node TLS chain and hostname verification.
// Never put root.key or server.key in this variable.
export function railwayDatabaseTls(caCertificate) {
  const ca = typeof caCertificate === "string" ? caCertificate.trim() : "";
  const validPem = ca.startsWith("-----BEGIN CERTIFICATE-----")
    && ca.includes("-----END CERTIFICATE-----");
  if (!validPem) {
    return {
      ssl: { rejectUnauthorized: false },
      configured: false
    };
  }
  return {
    ssl: { ca, rejectUnauthorized: true },
    configured: true
  };
}
