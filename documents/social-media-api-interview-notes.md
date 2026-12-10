# Interview notes: Social Media REST API

## 30-second summary

"I built a REST backend for a social media app with FastAPI and PostgreSQL. Users register and log in
with JWT, create and manage posts, and vote on posts. SQLAlchemy handles the ORM, Alembic the
schema migrations, and Pydantic validates every request and response. I wrote 45 unit and
integration tests with pytest that run against a separate PostgreSQL test database. GitHub Actions
lints, checks the migrations, runs the tests, builds a Docker image and deploys it to an AWS EC2
Ubuntu server, where Nginx sits in front of the API. The docs are generated automatically with Swagger."

## Request flow

```
Client ─► Nginx (:80) ─► Uvicorn worker ─► FastAPI router
                                              │  Depends(get_current_user) ─► decode JWT ─► load user
                                              │  Depends(get_db) ─► SQLAlchemy session
                                              ▼
                                         PostgreSQL
```

## Database design

| Table | Key columns | Notes |
|---|---|---|
| `users` | `id` PK, `email` UNIQUE, `password` (Argon2 hash), `created_at` | Email stored in lower case |
| `posts` | `id` PK, `title`, `content`, `published`, `created_at`, `owner_id` FK → users | `ON DELETE CASCADE` |
| `votes` | (`user_id`, `post_id`) composite PK, both FKs | The composite key makes "one vote per user per post" a database rule, not only app logic |

Vote counts: `SELECT posts.*, COUNT(votes.post_id) FROM posts LEFT JOIN votes ON ... GROUP BY posts.id`.
A LEFT JOIN keeps posts with zero votes.

## Questions you may get

**How does JWT authentication work here?**
`/login` checks the password against the Argon2 hash, then signs a token containing the user id (`sub`)
and an expiry (`exp`) with HS256 and the server's secret key. The client sends it as
`Authorization: Bearer <token>`. The `get_current_user` dependency verifies the signature and expiry
and loads the user; any failure returns 401. Tokens are stateless, so no session table is needed.

**Why Argon2 instead of storing passwords or using MD5/SHA?**
Argon2id is a slow, memory-hard, salted password hash designed against brute force. A random salt per
password means two users with the same password get different hashes (a test checks this).

**401 vs 403?**
401 means "not authenticated" (missing, invalid or expired token). 403 means "authenticated but not
allowed", for example editing someone else's post or a failed login.

**How did you isolate tests?**
Tests use a separate `<db>_test` database. The schema is created once per session, every test starts
by truncating the tables, and FastAPI's `dependency_overrides` swaps `get_db` for the test session.
Fixtures create users, tokens, an authorised client and sample posts.

**Why Alembic if SQLAlchemy can create tables?**
`create_all` cannot change an existing table. Alembic records each schema change as a versioned,
reversible migration, so every environment reaches the same schema with `alembic upgrade head`.
CI runs `alembic check` to fail the build if a model changes without a migration.

**What does the CI/CD pipeline do?**
On every push and pull request: Ruff lint and format check, migrations against a PostgreSQL service
container, `alembic check`, and pytest with coverage. On `main`: build a multi-stage Docker image, push
it to GitHub Container Registry tagged with the commit SHA, SSH into EC2, pull, restart with Docker
Compose, and hit `/health`.

**Why Nginx in front of Uvicorn?**
It is the public entry point. It handles slow clients and request size limits, adds gzip, can
terminate HTTPS, and keeps the app container off the public internet. The database has no public port at all.

**How would you scale it?**
More Uvicorn workers or containers behind a load balancer (the app is stateless thanks to JWT), a
managed database (Amazon RDS) with connection pooling, Redis caching for hot post lists, and
indexes on columns used for filtering (already indexed: `users.email`, `posts.owner_id`).

**What would you add next?**
Refresh tokens and logout via a token denylist, rate limiting on `/login`, comments and followers,
cursor-based pagination, full-text search with PostgreSQL `tsvector`, HTTPS with Let's Encrypt, and
structured logging with request IDs.

**How did you use AI coding assistants?**
For scaffolding and boilerplate. I reviewed every change, and the test suite plus the CI pipeline
check generated code before it merges.
