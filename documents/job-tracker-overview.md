# Job Application Tracker

A full-stack web app to track job applications from **wishlist** to **offer**: one place for every company, role, status, link and note, with a dashboard that shows where your job search stands.

Built by extending the open-source [Full Stack FastAPI Template](https://github.com/fastapi/full-stack-fastapi-template) (MIT) with custom data models, authenticated CRUD APIs, React/TypeScript components on a typed OpenAPI-generated client, and backend plus end-to-end tests that run in GitHub Actions on every pull request.


## Features

- **Track applications**: company, position, status, location, salary range, job link, date applied and notes
- **Six-stage pipeline**: Wishlist → Applied → Interview → Offer, plus Rejected and Withdrawn
- **Quick status change** from each row's menu (a `PATCH` that sends only the status)
- **Search and filter**: case-insensitive search on company or position, filter by status; filters live in the URL, so views can be bookmarked
- **Dashboard**: count per status (each card opens the filtered list) and recently updated applications
- **Private by design**: every user sees only their own applications; another user's record returns `404`, the same as a missing one
- **Accounts from the template**: sign-up, JWT login, password recovery by email, user settings, dark mode, admin user management

| Dashboard | Add application |
|---|---|

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, TanStack Router and Query, Tailwind CSS, shadcn/ui, react-hook-form + zod |
| API client | Generated from the backend's OpenAPI schema with `@hey-api/openapi-ts` (fully typed) |
| Backend | Python 3.14, FastAPI, SQLModel (SQLAlchemy + Pydantic), Alembic migrations, JWT auth, Argon2 hashing |
| Database | PostgreSQL |
| Testing | pytest (backend, 85 tests, ~93% coverage), Playwright (end-to-end, browser) |
| Tooling | uv, bun, Ruff, mypy, ty, Biome |
| DevOps | Docker Compose, GitHub Actions (lint, backend tests, Playwright, Docker Compose smoke test) |

## Architecture

```
Browser (React + TypeScript)
   │  typed client generated from OpenAPI  (ApplicationsService.readApplications(...))
   ▼
FastAPI  /api/v1/applications   ──  JWT auth dependency (CurrentUser)
   │  SQLModel models + Pydantic validation
   ▼
PostgreSQL   table "jobapplication"  (owner_id → user.id, ON DELETE CASCADE; indexes on owner_id, status)
```

### Data model: `JobApplication`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | primary key |
| `company`, `position` | string (1-255) | required |
| `status` | enum | `wishlist`, `applied` (default), `interview`, `offer`, `rejected`, `withdrawn` |
| `location` | string, optional | |
| `job_url` | string, optional | must start with `http://` or `https://` |
| `salary_range` | string, optional | free text, e.g. "4.5 - 6.5 LPA" |
| `applied_on` | date, optional | |
| `notes` | text (up to 5000), optional | |
| `owner_id` | UUID | the user who owns it |
| `created_at`, `updated_at` | timestamps | `updated_at` changes on every edit |

### API

All endpoints need a bearer token and act only on the caller's own applications.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/applications/` | List; query: `status`, `search`, `sort` (`created_at`, `updated_at`, `applied_on`, `company`), `order`, `skip`, `limit` (1-100) |
| `GET` | `/api/v1/applications/stats` | `{ total, by_status: { applied: 2, ... } }` |
| `GET` | `/api/v1/applications/{id}` | One application |
| `POST` | `/api/v1/applications/` | Create (`201`) |
| `PATCH` | `/api/v1/applications/{id}` | Partial update: only the fields sent change |
| `DELETE` | `/api/v1/applications/{id}` | Delete |

Interactive docs: <http://localhost:8000/docs>

## Run it locally

### With Docker (recommended)

```bash
docker compose watch
```

Then open the frontend at <http://localhost:5173> and the API docs at <http://localhost:8000/docs>. Log in with `FIRST_SUPERUSER` / `FIRST_SUPERUSER_PASSWORD` from `.env`. Change `SECRET_KEY`, `FIRST_SUPERUSER_PASSWORD` and `POSTGRES_PASSWORD` in `.env` before deploying anywhere.

### On Windows without Docker

Double-click **`setup-local.bat`**. It uses your local PostgreSQL, installs [uv](https://docs.astral.sh/uv/) and [bun](https://bun.sh) if needed, creates the database, runs migrations and starts the backend and frontend. Details are in [`docs/WINDOWS_SETUP.md`](docs/WINDOWS_SETUP.md).

### Manually

```bash
# backend (needs PostgreSQL running; settings come from ../.env)
cd backend
uv sync
uv run bash scripts/prestart.sh          # migrations + first superuser
uv run fastapi dev app/main.py

# frontend (in another terminal)
cd frontend
bun install
bun run dev
```

After changing the backend API, regenerate the typed client: `bash scripts/generate-client.sh`.

## Tests

```bash
# Backend: 85 pytest tests with coverage
cd backend && uv run bash scripts/tests-start.sh

# End-to-end: Playwright drives a real browser against the running app
cd frontend && bunx playwright test
```

The new feature adds **38 backend tests** (CRUD, validation, filtering, search with escaped wildcards, sorting, pagination, stats, privacy between users, cascade delete) and **16 Playwright tests** (create, validation, edit, move status, delete, filter, search, dashboard counts, privacy).

## CI and workflow

Every pull request runs four GitHub Actions workflows:

| Workflow | What it checks |
|---|---|
| **Lint** | Ruff, mypy, ty (backend); Biome and a TypeScript production build (frontend) |
| **Test Backend** | Alembic migrations + pytest against PostgreSQL; fails under 90% coverage |
| **Playwright Tests** | Full stack in Docker Compose, end-to-end tests sharded across 4 runners |
| **Test Docker Compose** | Images build and the services start and answer health checks |

Development follows a feature-branch and pull-request workflow: work happens on a `feature/...` branch, a pull request (with the template in `.github/pull_request_template.md`) is reviewed, and it merges into `main` only when every check is green.

## Credits

Built on the [Full Stack FastAPI Template](https://github.com/fastapi/full-stack-fastapi-template) by Sebastián Ramírez and contributors, MIT licence (see [LICENSE](LICENSE)). Template guides kept for reference: [development.md](development.md), [deployment.md](deployment.md).
