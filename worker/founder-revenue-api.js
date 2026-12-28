function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    }
  });
}

function safeCount(value) {
  const parsed = Number(value ?? 0);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

// The caller must pass the result of the existing private founder session check.
export async function handleFounderRevenueRequest(request, env, authorized) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/founder/revenue") return null;
  if (request.method !== "GET") return json({ error: "Method not allowed." }, 405);
  if (!authorized) return json({ error: "Founder sign-in required." }, 401);
  if (!env.TRAPA_DB_POOL?.query) return json({ error: "Verified TRAPA revenue storage is not connected." }, 503);

  try {
    const result = await env.TRAPA_DB_POOL.query(`
      SELECT
        COALESCE(SUM(gross_cents), 0)::text AS total_gross_cents,
        COALESCE(SUM(gross_cents) FILTER (
          WHERE verified_at >= date_trunc('day', NOW() AT TIME ZONE 'Africa/Johannesburg')
            AT TIME ZONE 'Africa/Johannesburg'
        ), 0)::text AS today_gross_cents,
        COALESCE(SUM(gross_cents) FILTER (
          WHERE verified_at >= date_trunc('month', NOW() AT TIME ZONE 'Africa/Johannesburg')
            AT TIME ZONE 'Africa/Johannesburg'
        ), 0)::text AS month_gross_cents,
        COUNT(*)::text AS verified_transactions
      FROM trapa_platform_revenue_ledger
      WHERE currency = 'ZAR'
    `);
    const row = result.rows?.[0] || {};
    const total = safeCount(row.total_gross_cents);
    const today = safeCount(row.today_gross_cents);
    const month = safeCount(row.month_gross_cents);
    const count = safeCount(row.verified_transactions);
    if ([total, today, month, count].some(value => value === null)) {
      return json({ error: "Revenue records returned an invalid amount." }, 503);
    }
    return json({
      currency: "ZAR",
      totalReceivedCents: total,
      receivedTodayCents: today,
      receivedThisMonthCents: month,
      verifiedTransactions: count,
      availableToWithdrawCents: null,
      payoutStatus: "not_connected",
      note: "Verified gross sales are not the same as settled funds available to withdraw."
    });
  } catch {
    return json({ error: "Verified TRAPA revenue records are not available. Confirm that the platform revenue migration has been reviewed and applied." }, 503);
  }
}
