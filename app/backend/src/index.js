import pg from "pg";
import { createApp } from "./app.js";
import { createTaskStore } from "./store.js";
import { migrateWithRetry } from "./migrate.js";

const log = (level, msg) =>
  console.log(JSON.stringify({ time: new Date().toISOString(), level, msg }));

const { DATABASE_URL, PORT = "3000" } = process.env;
if (!DATABASE_URL) {
  log("error", "DATABASE_URL is required");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 10 });
pool.on("error", (err) => log("error", `idle database client error: ${err.message}`));

await migrateWithRetry(pool);

const server = createApp(createTaskStore(pool)).listen(Number(PORT), "0.0.0.0", () =>
  log("info", `API listening on port ${PORT}`)
);

// Graceful shutdown so `docker stop` / redeploys don't drop in-flight requests
async function shutdown(signal) {
  log("info", `${signal} received, shutting down`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
