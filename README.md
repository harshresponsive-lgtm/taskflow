# TaskFlow: a 3-tier app for your DevOps project

A small task manager with three clearly separated tiers:

```
React (Vite)  ──/api/*──►  Node.js + Express API  ──►  PostgreSQL
  app/frontend                 app/backend              (you provide)
```

Only the application is included. Docker, Compose, CI/CD, Terraform and monitoring
config are intentionally left out; those are your DevOps work.

## Layout
```
app/backend/    Express API, SQL migrations, tests, ESLint
app/frontend/   React + Vite UI, tests, ESLint
.nvmrc          Node 22
```
Put your own `infra/`, `deploy/`, `.github/workflows/` and Dockerfiles next to `app/`.

## Contract your DevOps files can rely on

| Item | Value |
|---|---|
| Node version | **22** (current test tooling needs 22+; Node 20 is end-of-life) |
| Backend port | `3000` (env `PORT`), listens on `0.0.0.0` |
| Backend start | `npm start` (`node src/index.js`) |
| Required env | `DATABASE_URL=postgres://user:pass@host:5432/db` (the app exits if missing) |
| H  ealth check | `GET /health` → `200 {"status":"ok"}`, or `503` if the database is unreachable |
| Metrics | `GET /metrics` (Prometheus format) for your monitoring week |
| Database setup | Automatic: SQL files in `backend/migrations/` run on startup (retries while the DB boots) |
| Frontend build | `npm run build` → static files in `app/frontend/dist/` |
| API prefix | The browser calls **`/api/...`**. Your reverse proxy must strip the prefix: `/api/tasks` → backend `/tasks` |
| Lint / tests | `npm run lint` and `npm test` in each folder (no database needed for tests) |
| Shutdown | Handles SIGTERM gracefully (safe for `docker stop` and redeploys) |

Do not expose `/metrics` publicly in production: have Prometheus scrape the backend directly
(or block that path in your proxy).

## API
| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/health` | | 200 / 503 |
| GET | `/tasks` | | list, newest first |
| POST | `/tasks` | `{"title": "..."}` | 201 + task |
| PATCH | `/tasks/:id` | `{"done": true}` and/or `{"title": "..."}` | updated task |
| DELETE | `/tasks/:id` | | 204 |

## Run it locally (no Docker files needed)
You need PostgreSQL 14+ running somewhere. Create a database and user, then:

```bash
# Terminal 1: API
cd app/backend
cp .env.example .env        # edit DATABASE_URL if yours differs
npm ci
npm run dev                 # http://localhost:3000/health

# Terminal 2: UI
cd app/frontend
npm ci
npm run dev                 # http://localhost:5173  (proxies /api to :3000)
```
Point the UI at a different API with `API_URL=http://host:3000 npm run dev`.

## Checks
```bash
cd app/backend  && npm run lint && npm test
cd app/frontend && npm run lint && npm test && npm run build
```

## What was verified
Backend and frontend lint, tests and production build pass; `npm audit` reports 0
vulnerabilities in both; the API was exercised against a real PostgreSQL (create, update,
list, delete, idempotent migrations, graceful shutdown) and through the Vite `/api` proxy.
