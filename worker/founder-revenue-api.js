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

function amount(value) {
  const parsed = Number(value ?? 0);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function signedAmount(value) {
  const parsed = Number(value ?? 0);
  return Number.isSafeInteger(parsed) ? parsed : null;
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
      WITH bounds AS (
        SELECT
          date_trunc('day', NOW() AT TIME ZONE 'Africa/Johannesburg') AT TIME ZONE 'Africa/Johannesburg' AS start_day,
          date_trunc('month', NOW() AT TIME ZONE 'Africa/Johannesburg') AT TIME ZONE 'Africa/Johannesburg' AS start_month
      )
      SELECT
        (SELECT COALESCE(SUM(gross_cents), 0) FROM trapa_platform_revenue_ledger)
          - (SELECT COALESCE(SUM(refund_cents), 0) FROM trapa_platform_revenue_refunds) AS total_gross_cents,
        ((SELECT COALESCE(SUM(gross_cents), 0) FROM trapa_platform_revenue_ledger, bounds WHERE verified_at >= bounds.start_day)
          - (SELECT COALESCE(SUM(refund_cents), 0) FROM trapa_platform_revenue_refunds, bounds WHERE verified_at >= bounds.start_day)) AS today_gross_cents,
        ((SELECT COALESCE(SUM(gross_cents), 0) FROM trapa_platform_revenue_ledger, bounds WHERE verified_at >= bounds.start_month)
          - (SELECT COALESCE(SUM(refund_cents), 0) FROM trapa_platform_revenue_refunds, bounds WHERE verified_at >= bounds.start_month)) AS month_gross_cents,
        (SELECT COUNT(*) FROM trapa_platform_revenue_ledger) AS verified_transactions
      FROM bounds
    `);
    const row = result.rows?.[0] || {};
    const total = amount(row.total_gross_cents);
    const today = signedAmount(row.today_gross_cents);
    const month = signedAmount(row.month_gross_cents);
    const count = amount(row.verified_transactions);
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
      note: "Verified receipts are reduced by processed refunds; this is not a provider-confirmed withdrawable balance."
    }, 200);
  } catch {
    return json({ error: "Verified TRAPA revenue records are not available. Confirm that the platform revenue and refund migrations have been reviewed and applied." }, 503);
  }
}
