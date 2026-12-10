# Social Media REST API


A production-style social media backend built with **FastAPI**, **PostgreSQL** and **SQLAlchemy**.
Users register, log in with JWT, create and manage posts, and vote on posts. The project includes
Alembic migrations, a pytest suite against a real PostgreSQL database, Docker, a GitHub Actions
CI/CD pipeline, and a Docker Compose + Nginx setup for an AWS EC2 Ubuntu server.

**Tech stack:** Python 3.12 · FastAPI · SQLAlchemy 2 · PostgreSQL 16 · Alembic · Pydantic v2 ·
PyJWT · Argon2 (pwdlib) · pytest · Ruff · Docker / Docker Compose · Nginx · GitHub Actions · AWS EC2

---

## Features

- **JWT authentication**: OAuth2 password flow, signed tokens with expiry, Argon2id password hashing
- **Posts CRUD**: only the owner can edit or delete a post (403 otherwise)
- **Voting**: one vote per user per post (composite primary key), add or remove, vote counts via `LEFT JOIN ... GROUP BY`
- **Search and pagination**: `?search=`, `?limit=` (1 to 100) and `?skip=`
- **Validation**: Pydantic schemas for every request and response (passwords are never returned)
- **Migrations**: Alembic, with `alembic check` in CI to catch models and migrations drifting apart
- **Tests**: 45 unit and integration tests on an isolated PostgreSQL test database, 97% coverage
- **Docs**: interactive Swagger UI at `/docs`, ReDoc at `/redoc`, OpenAPI JSON at `/openapi.json`
- **Ops**: multi-stage Docker image running as non-root with a health check; Nginx reverse proxy; automatic deployment on every push to `main`

## API endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/users` | - | Register (email, password of 8+ characters) |
| POST | `/login` | - | Log in (form fields `username` = email, `password`) and get a bearer token |
| GET | `/users/me` | ✔ | Current user |
| GET | `/users/{id}` | - | Public user profile |
| GET | `/posts` | ✔ | List posts with vote counts (`limit`, `skip`, `search`) |
| GET | `/posts/{id}` | ✔ | One post with its vote count |
| POST | `/posts` | ✔ | Create a post |
| PUT | `/posts/{id}` | ✔ owner | Update a post |
| DELETE | `/posts/{id}` | ✔ owner | Delete a post (its votes are removed by `ON DELETE CASCADE`) |
| POST | `/vote` | ✔ | `{"post_id": 1, "dir": 1}` to vote, `"dir": 0` to remove the vote |
| GET | `/health` | - | Liveness and database check |

## Project structure

```
social-media-api/
├── app/
│   ├── main.py            # FastAPI app, CORS, routers, health check
│   ├── config.py          # Settings from environment variables / .env
│   ├── database.py        # Engine, session, get_db dependency
│   ├── models.py          # SQLAlchemy models: User, Post, Vote
│   ├── schemas.py         # Pydantic request and response models
│   ├── security.py        # Argon2 hashing, JWT create/verify, current-user dependency
│   └── routers/           # auth.py, users.py, posts.py, votes.py
├── alembic/               # Migration environment and versions
├── tests/                 # pytest fixtures and tests
├── nginx/nginx.conf       # Reverse proxy config for production
├── scripts/               # Container entrypoint, EC2 setup, test-DB SQL
├── .github/workflows/     # CI/CD pipeline
├── Dockerfile
├── docker-compose.yml     # Local development (API + PostgreSQL)
├── docker-compose.prod.yml# Production (Nginx + API + PostgreSQL)
└── docs/                  # DEPLOYMENT.md, INTERVIEW_NOTES.md
```

---

## Run it on Windows

You need **Git** and **one** of these two setups. Option B uses less disk space.

| Software | Download | Needed for |
|---|---|---|
| Git for Windows | https://git-scm.com/download/win | Both options |
| Docker Desktop | https://www.docker.com/products/docker-desktop/ | Option A |
| Python 3.12 (3.11 or newer works) | https://www.python.org/downloads/windows/ (tick "Add python.exe to PATH") | Option B, and for running tests |
| PostgreSQL 16 | https://www.postgresql.org/download/windows/ (remember the password you set for `postgres`) | Option B |
| VS Code (optional) | https://code.visualstudio.com/ | Editing |

Open **PowerShell** in this folder first:

```powershell
cd "D:\Accenture project\social-media-api"
```

### Quickest: one-click setup (Python + local PostgreSQL)

Double-click **`setup-local.bat`**. It finds PostgreSQL and Python, asks for your `postgres`
password, creates both databases, installs the packages into `.venv`, writes `.env` with a random
`SECRET_KEY`, runs the migrations, the 45 tests and the linter, then starts the API and opens
http://localhost:8000/docs. Everything it prints is also saved to `setup-log.txt`.

### Option A: Docker (API + database in containers)

```powershell
copy .env.example .env          # then open .env and set SECRET_KEY
docker compose up --build
```

Open http://localhost:8000/docs. Stop with `Ctrl+C`; `docker compose down` removes the containers
(add `-v` to also delete the database volume).

### Option B: Python + local PostgreSQL

```powershell
# 1. Create the two databases (enter your postgres password when asked)
psql -U postgres -c "CREATE DATABASE social_media_api;"
psql -U postgres -c "CREATE DATABASE social_media_api_test;"

# 2. Virtual environment and dependencies
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1          # if blocked: Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
pip install -r requirements-dev.txt

# 3. Configuration: copy, then edit DATABASE_PASSWORD and SECRET_KEY in .env
copy .env.example .env

# 4. Create the tables and start the server
alembic upgrade head
uvicorn app.main:app --reload
```

Open http://localhost:8000/docs.

> If `psql` is not recognised, use the full path, for example
> `"C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres`, or create the databases in pgAdmin.
>
> With Miniconda instead of venv: `conda create -n smapi python=3.12 -y` then `conda activate smapi`.

### Try it in Swagger UI

1. `POST /users` with `{"email": "you@example.com", "password": "password123"}`
2. Click **Authorize** (top right), enter the same email as *username* and the password
3. `POST /posts`, `GET /posts`, `POST /vote` now work with your token

### Run the tests and linter

The tests need PostgreSQL running with the `social_media_api_test` database. With Option A, the
Docker database creates it automatically and is reachable on `localhost:5432`.

```powershell
pytest --cov=app                  # 45 tests
ruff check .
ruff format --check .
```

### Database migrations

```powershell
alembic revision --autogenerate -m "describe the change"   # after editing models.py
alembic upgrade head
alembic downgrade -1
```

---

## CI/CD pipeline

`.github/workflows/ci-cd.yml` runs on every push and pull request:

1. **test**: starts a PostgreSQL 16 service, runs Ruff, applies migrations, runs `alembic check`, then runs pytest with coverage
2. **build** (push to `main` only): builds the Docker image and pushes it to GitHub Container Registry as `latest` and as the commit SHA
3. **deploy** (push to `main`, when EC2 secrets are set): copies the Compose and Nginx files to the server over SSH, pulls the new image, restarts the containers and checks `/health`

Until the EC2 secrets are added, the deploy job skips itself, so the pipeline stays green.

## Put it on GitHub

**First, move the workflow into place.** GitHub only runs workflows from `.github\workflows`.
The file was delivered in `github-workflow\` because that folder could not be written remotely:

```powershell
mkdir .github\workflows -Force
move github-workflow\ci-cd.yml .github\workflows\ci-cd.yml
rmdir github-workflow
```

Then create an empty repository called `social-media-api` on GitHub (no README), and run:

```powershell
git init
git add .
git commit -m "Initial commit: FastAPI social media API"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-USERNAME/social-media-api.git
git push -u origin main
```

Replace `YOUR-GITHUB-USERNAME` here and in the badge at the top of this file.

## Deploy to AWS EC2

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for the full step-by-step guide.
