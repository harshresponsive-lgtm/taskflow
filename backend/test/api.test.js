import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/app.js";

/** In-memory stand-in for the Postgres-backed store (same interface). */
function createFakeStore() {
  let tasks = [];
  let nextId = 1;
  return {
    healthy: true,
    reset() {
      tasks = [];
      nextId = 1;
      this.healthy = true;
    },
    async ping() {
      if (!this.healthy) throw new Error("db down");
    },
    async list() {
      return [...tasks].reverse();
    },
    async create(title) {
      const task = { id: nextId++, title, done: false, created_at: new Date().toISOString() };
      tasks.push(task);
      return task;
    },
    async update(id, { title, done }) {
      const task = tasks.find((t) => t.id === id);
      if (!task) return null;
      if (title !== undefined) task.title = title;
      if (done !== undefined) task.done = done;
      return task;
    },
    async remove(id) {
      const before = tasks.length;
      tasks = tasks.filter((t) => t.id !== id);
      return tasks.length < before;
    },
  };
}

const store = createFakeStore();
let server;
let base;

before(async () => {
  const app = createApp(store, { logger: () => {} });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());
beforeEach(() => store.reset());

const send = (path, method = "GET", body) =>
  fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test("GET /health returns 200 when the database is reachable", async () => {
  const res = await send("/health");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "ok" });
});

test("GET /health returns 503 when the database is down", async () => {
  store.healthy = false;
  const res = await send("/health");
  assert.equal(res.status, 503);
});

test("POST /tasks creates a task and trims the title", async () => {
  const res = await send("/tasks", "POST", { title: "  write tests  " });
  assert.equal(res.status, 201);
  const task = await res.json();
  assert.equal(task.title, "write tests");
  assert.equal(task.done, false);
});

test("POST /tasks rejects an empty or missing title", async () => {
  assert.equal((await send("/tasks", "POST", { title: "   " })).status, 400);
  assert.equal((await send("/tasks", "POST", {})).status, 400);
});

test("GET /tasks lists tasks, newest first", async () => {
  await send("/tasks", "POST", { title: "first" });
  await send("/tasks", "POST", { title: "second" });
  const tasks = await (await send("/tasks")).json();
  assert.deepEqual(tasks.map((t) => t.title), ["second", "first"]);
});

test("PATCH /tasks/:id toggles done", async () => {
  const { id } = await (await send("/tasks", "POST", { title: "toggle me" })).json();
  const res = await send(`/tasks/${id}`, "PATCH", { done: true });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).done, true);
});

test("PATCH validates input and handles unknown ids", async () => {
  assert.equal((await send("/tasks/abc", "PATCH", { done: true })).status, 400);
  assert.equal((await send("/tasks/1", "PATCH", { done: "yes" })).status, 400);
  assert.equal((await send("/tasks/1", "PATCH", {})).status, 400);
  assert.equal((await send("/tasks/999", "PATCH", { done: true })).status, 404);
});

test("DELETE /tasks/:id removes a task", async () => {
  const { id } = await (await send("/tasks", "POST", { title: "delete me" })).json();
  assert.equal((await send(`/tasks/${id}`, "DELETE")).status, 204);
  assert.equal((await send(`/tasks/${id}`, "DELETE")).status, 404);
});

test("malformed JSON gets a 400, not a 500", async () => {
  const res = await fetch(`${base}/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{not json",
  });
  assert.equal(res.status, 400);
});

test("GET /metrics exposes Prometheus metrics", async () => {
  await send("/tasks");
  const res = await send("/metrics");
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /http_request_duration_seconds/);
});
