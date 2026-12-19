import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";

const { Pool } = pg;
const migrationFiles = [
  "001_user_accounts_and_projects.sql",
  "002_push_subscriptions.sql",
  "002_storefronts_and_orders.sql",
  "003_verified_payments_ledger.sql",
  "004_platform_revenue_ledger.sql",
  "005_digital_product_orders.sql",
  "006_digital_product_download_tokens.sql",
  "007_platform_revenue_refunds.sql"
];

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required. No migration was run.");
  process.exitCode = 1;
} else {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1,
    connectionTimeoutMillis: 10000
  });
  let client;
  try {
    client = await pool.connect();
    await client.query("SELECT pg_advisory_lock(731904221)");
    await client.query(`
      CREATE TABLE IF NOT EXISTS trapa_schema_migrations (
        filename TEXT PRIMARY KEY,
        checksum CHAR(64) NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    for (const filename of migrationFiles) {
      const sqlPath = join(process.cwd(), "migrations", filename);
      const source = await readFile(sqlPath, "utf8");
      const checksum = createHash("sha256").update(source).digest("hex");
      const existing = await client.query(
        "SELECT checksum FROM trapa_schema_migrations WHERE filename = $1",
        [filename]
      );

      if (existing.rows[0]) {
        if (existing.rows[0].checksum !== checksum) {
          throw new Error("Applied migration checksum differs: " + filename);
        }
        console.log("Already applied:", filename);
        continue;
      }

      const body = source
        .replace(/^\\s*BEGIN;\\s*/i, "")
        .replace(/\\s*COMMIT;\\s*$/i, "");
      await client.query("BEGIN");
      try {
        await client.query(body);
        await client.query(
          "INSERT INTO trapa_schema_migrations (filename, checksum) VALUES ($1, $2)",
          [filename, checksum]
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      }
      console.log("Applied:", filename);
    }
    console.log("TRAPA database migrations are up to date.");
  } catch (error) {
    console.error("Migration stopped safely:", error instanceof Error ? error.message : "unknown error");
    process.exitCode = 1;
  } finally {
    if (client) {
      await client.query("SELECT pg_advisory_unlock(731904221)").catch(() => {});
      client.release();
    }
    await pool.end();
  }
}
