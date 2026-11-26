import { readdir, readFile } from "node:fs/promises";

const MIGRATIONS_DIR = new URL("../migrations/", import.meta.url);

/** Applies any *.sql file in /migrations that has not been applied yet, in name order. */
export async function migrate(pool) {
  await pool.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
  );
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith(".sql")).sort();
  const { rows } = await pool.query("SELECT name FROM schema_migrations");
  const applied = new Set(rows.map((r) => r.name));

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(new URL(file, MIGRATIONS_DIR), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      log("info", `migration applied: ${file}`);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  }
}

/** The database container may still be starting, so retry for a while before giving up. */
export async function migrateWithRetry(pool, attempts = 15, delayMs = 2000) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await migrate(pool);
      return;
    } catch (err) {
      if (i === attempts) throw err;
      log("warn", `database not ready (attempt ${i}/${attempts}): ${err.message}`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

function log(level, msg) {
  console.log(JSON.stringify({ time: new Date().toISOString(), level, msg }));
}
