import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "./App.jsx";

function mockApi(initialTasks = []) {
  let tasks = [...initialTasks];
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const method = options.method ?? "GET";
    const json = (body, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

    if (url === "/api/health") return json({ status: "ok" });
    if (url === "/api/tasks" && method === "GET") return json(tasks);
    if (url === "/api/tasks" && method === "POST") {
      const task = { id: tasks.length + 1, title: JSON.parse(options.body).title, done: false };
      tasks = [task, ...tasks];
      return json(task, 201);
    }
    return json({ error: "unexpected request" }, 500);
  });
}

beforeEach(() => mockApi([{ id: 1, title: "existing task", done: false }]));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("shows tasks loaded from the API and a healthy badge", async () => {
  render(<App />);
  expect(await screen.findByText("existing task")).toBeTruthy();
  await waitFor(() => expect(screen.getByText("API: healthy")).toBeTruthy());
});

test("adds a new task", async () => {
  render(<App />);
  await screen.findByText("existing task");

  fireEvent.change(screen.getByLabelText("New task"), { target: { value: "brand new task" } });
  fireEvent.click(screen.getByRole("button", { name: "Add" }));

  expect(await screen.findByText("brand new task")).toBeTruthy();
});
