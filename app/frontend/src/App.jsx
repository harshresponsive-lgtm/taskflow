import { useCallback, useEffect, useState } from "react";
import { createTask, deleteTask, getHealth, listTasks, setDone } from "./api.js";

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [apiUp, setApiUp] = useState(null); // null = checking

  const refresh = useCallback(async () => {
    try {
      setTasks(await listTasks());
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Poll API health so the badge reflects reality (handy when demoing rollbacks/alerts)
  useEffect(() => {
    let active = true;
    const check = () =>
      getHealth()
        .then(() => active && setApiUp(true))
        .catch(() => active && setApiUp(false));
    check();
    const timer = setInterval(check, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  async function run(action) {
    try {
      await action();
      await refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleAdd(event) {
    event.preventDefault();
    const text = title.trim();
    if (!text) return;
    setTitle("");
    run(() => createTask(text));
  }

  const remaining = tasks.filter((t) => !t.done).length;

  return (
    <main className="container">
      <header className="header">
        <h1>TaskFlow</h1>
        <h1>TaskFlow — Version 2</h1>
        <span className={`badge ${apiUp === null ? "" : apiUp ? "up" : "down"}`}>
          API: {apiUp === null ? "checking" : apiUp ? "healthy" : "down"}
        </span>
      </header>

      <form className="add" onSubmit={handleAdd}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs doing?"
          maxLength={200}
          aria-label="New task"
        />
        <button type="submit" disabled={!title.trim()}>
          Add
        </button>
      </form>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="muted">Loading…</p>
      ) : tasks.length === 0 ? (
        <p className="muted">No tasks yet. Add your first one above.</p>
      ) : (
        <ul className="list">
          {tasks.map((task) => (
            <li key={task.id} className={task.done ? "done" : ""}>
              <label>
                <input
                  type="checkbox"
                  checked={task.done}
                  onChange={() => run(() => setDone(task.id, !task.done))}
                />
                <span>{task.title}</span>
              </label>
              <button
                className="delete"
                onClick={() => run(() => deleteTask(task.id))}
                aria-label={`Delete ${task.title}`}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      {tasks.length > 0 && (
        <p className="muted">
          {remaining} of {tasks.length} remaining
        </p>
      )}
    </main>
  );
}
