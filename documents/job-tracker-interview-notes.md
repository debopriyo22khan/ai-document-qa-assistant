# Interview notes: Job Application Tracker

## 30-second summary

"I took the open-source Full Stack FastAPI Template and turned it into a job application tracker. On the backend I added a JobApplication data model with a six-stage status pipeline, owner-scoped CRUD endpoints with filtering, search, sorting and pagination, a stats endpoint and an Alembic migration. On the frontend I regenerated the typed TypeScript client from the OpenAPI schema and built the applications table, add/edit dialogs, quick status changes, URL-based filters and a dashboard with React and TypeScript. I added 38 pytest tests and 16 Playwright end-to-end tests, and every pull request runs lint, backend tests, Playwright and a Docker Compose check in GitHub Actions. I worked on a feature branch and merged through a pull request."

## What I changed in the template

| Area | Change |
|---|---|
| Data model | Replaced the demo `Item` with `JobApplication` (company, position, status enum, location, job URL, salary range, applied date, notes, timestamps) |
| API | `/applications` CRUD with `PATCH` partial updates, filters, case-insensitive search with escaped wildcards, sorting, bounded pagination, `/stats` |
| Security | Applications are private: another user's id returns 404 (not 403), so ids cannot be probed; even superusers cannot read them |
| Database | Alembic migration (create `jobapplication` with indexes on `owner_id` and `status`, drop `item`), tested up and down |
| Frontend | Typed client regenerated; reusable form fields with a zod schema shared by Add/Edit; status badges; row menu with "Move to"; debounced search; filters in the URL; dashboard stats and recent activity |
| Tests | 38 backend tests (85 total, ~93% coverage) and 16 Playwright tests |
| CI | Lint workflow added; template workflows switched to `main`; upstream-only workflows removed |
| Local dev | Optional git-ignored `.env.local` for secrets; one-click Windows setup without Docker |

## Why these decisions

- **Typed OpenAPI client:** the frontend types come from the backend schema. If the API changes and the client is regenerated, TypeScript shows every place that breaks, so frontend and backend cannot silently drift apart.
- **PATCH, not PUT:** a status change sends one field. PATCH with `exclude_unset` updates only what was sent and leaves the rest untouched.
- **404 for other users' records:** a 403 would confirm that the id exists. Returning 404 leaks nothing.
- **Status stored as a short string with a Python enum:** validation happens in Pydantic, and adding a status later needs no PostgreSQL enum type migration.
- **Filters in the URL:** refresh, back button and sharing a link all keep the same view.
- **Debounced search (300 ms):** avoids one API call per key press.
- **Tests seed data through the API:** Playwright tests focus on what they check and stay fast; each describe block uses its own user, so tests do not depend on each other.

## Likely questions

**What is the Full Stack FastAPI Template?** The official FastAPI project template: FastAPI + SQLModel + PostgreSQL backend, React + TypeScript frontend, JWT auth, Docker Compose and CI. I used it as the foundation and built the product features on top.

**What exactly did you build versus what came with the template?** The template gave authentication, user management, the UI kit and the CI setup. I built the job-application domain end to end: model, migration, API, typed client usage, pages and components, the dashboard, and the tests for all of it.

**How do pytest and Playwright tests differ?** pytest tests call the API directly and check logic, validation and database behaviour quickly. Playwright drives a real browser through the full stack, the way a user would, and catches problems between frontend and backend.

**How does the PR workflow work?** I create a `feature/...` branch, commit in small steps, push, and open a pull request against `main`. GitHub Actions runs lint, backend tests, Playwright and the Docker Compose check. The PR is reviewed and merged only when every check is green.

**How is search safe?** SQLAlchemy sends the search text as a bound parameter, and `icontains(..., autoescape=True)` escapes `%` and `_`, so a search for `%` matches a literal percent sign rather than everything. A test covers this.

**What would you add next?** Reminders for follow-ups, a Kanban board with drag-and-drop between statuses, CSV import and export, file attachments for resumes, and charts of applications over time.
