// All calls go through /api so the same code works in dev (Vite proxy) and in production (reverse proxy).
const BASE = "/api";

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body.error) message = body.error;
    } catch {
      /* non-JSON error body */
    }
    throw new Error(message);
  }
  return res.status === 204 ? null : res.json();
}

export const getHealth = () => request("/health");
export const listTasks = () => request("/tasks");
export const createTask = (title) =>
  request("/tasks", { method: "POST", body: JSON.stringify({ title }) });
export const setDone = (id, done) =>
  request(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ done }) });
export const deleteTask = (id) => request(`/tasks/${id}`, { method: "DELETE" });
