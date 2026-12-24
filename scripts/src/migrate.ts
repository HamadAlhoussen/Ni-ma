// Applies pending SQL files in lib/db/migrations once each, tracked in schema_migrations.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

const dir = path.resolve(import.meta.dirname, "../../lib/db/migrations");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("SELECT pg_advisory_lock(727274)");
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const done = new Set(
    (await client.query("SELECT version FROM schema_migrations")).rows.map((r) => r.version),
  );
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(file)) continue;
    // Each file and its bookkeeping row commit together.
    const sql = (await readFile(path.join(dir, file), "utf8")).replace(/^\s*(BEGIN|COMMIT);\s*$/gm, "");
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [file]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    console.log(`applied ${file}`);
  }
  console.log("database is up to date");
} finally {
  await client.end();
}
