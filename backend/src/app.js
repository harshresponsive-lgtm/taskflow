import express from "express";
import helmet from "helmet";
import { httpMetrics, register } from "./metrics.js";

const MAX_ID = 2147483647; // Postgres INTEGER max
const MAX_TITLE = 200;

const defaultLogger = (entry) => console.log(JSON.stringify(entry));

function parseId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 && id <= MAX_ID ? id : null;
}

function cleanTitle(value) {
  if (typeof value !== "string") return null;
  const title = value.trim();
  return title.length > 0 && title.length <= MAX_TITLE ? title : null;
}

export function createApp(store, { logger = defaultLogger } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(express.json({ limit: "10kb" }));
  app.use(httpMetrics);

  // Structured request log (skips noisy probe endpoints)
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on("finish", () => {
      if (req.path === "/health" || req.path === "/metrics") return;
      logger({
        time: new Date().toISOString(),
        level: "info",
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Number(process.hrtime.bigint() - start) / 1e6,
      });
    });
    next();
  });

  // Liveness + dependency check. 200 only if the database answers.
  app.get("/health", async (_req, res) => {
    try {
      await store.ping();
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "unavailable", error: "database unreachable" });
    }
  });

  // Prometheus scrape endpoint
  app.get("/metrics", async (_req, res) => {
    res.set("Content-Type", register.contentType);
    res.send(await register.metrics());
  });

  app.get("/tasks", async (_req, res, next) => {
    try {
      res.json(await store.list());
    } catch (err) {
      next(err);
    }
  });

  app.post("/tasks", async (req, res, next) => {
    const title = cleanTitle(req.body?.title);
    if (!title) {
      return res.status(400).json({ error: `title is required (1-${MAX_TITLE} characters)` });
    }
    try {
      res.status(201).json(await store.create(title));
    } catch (err) {
      next(err);
    }
  });

  app.patch("/tasks/:id", async (req, res, next) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid task id" });

    const changes = {};
    if (req.body?.title !== undefined) {
      changes.title = cleanTitle(req.body.title);
      if (!changes.title) {
        return res.status(400).json({ error: `title must be 1-${MAX_TITLE} characters` });
      }
    }
    if (req.body?.done !== undefined) {
      if (typeof req.body.done !== "boolean") {
        return res.status(400).json({ error: "done must be true or false" });
      }
      changes.done = req.body.done;
    }
    if (Object.keys(changes).length === 0) {
      return res.status(400).json({ error: "nothing to update" });
    }

    try {
      const task = await store.update(id, changes);
      if (!task) return res.status(404).json({ error: "task not found" });
      res.json(task);
    } catch (err) {
      next(err);
    }
  });

  app.delete("/tasks/:id", async (req, res, next) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid task id" });
    try {
      const removed = await store.remove(id);
      if (!removed) return res.status(404).json({ error: "task not found" });
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  });

  app.use((_req, res) => res.status(404).json({ error: "not found" }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({ error: "invalid JSON body" });
    }
    logger({ time: new Date().toISOString(), level: "error", msg: err.message });
    res.status(500).json({ error: "internal server error" });
  });

  return app;
}
