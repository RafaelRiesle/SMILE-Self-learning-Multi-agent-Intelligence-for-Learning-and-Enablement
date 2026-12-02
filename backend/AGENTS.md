# AGENTS.md – backend/

API for the frontend: login, profile, chat history, home page overview. Stores everything in
PostgreSQL and calls the agent service for AI answers. Python 3.13, uv, FastAPI,
SQLAlchemy 2 (async, asyncpg), Alembic.

## Commands (in `backend/`)

Tests need a running PostgreSQL with the database `smile_test`.
Default URL: `postgresql+asyncpg://smile:smile@localhost:5432/smile_test`; override it with
`SMILE_TEST_DATABASE_URL`. The database must use UTF8.

```bash
uv sync
docker compose up -d db                              # from repo root; port 127.0.0.1:5432
docker compose exec db createdb -U smile smile_test   # once <!-- TODO prüfen -->
SMILE_TEST_DATABASE_URL=postgresql+asyncpg://smile:<POSTGRES_PASSWORD>@localhost:5432/smile_test uv run pytest
uv run ty check && uv run ruff check . && uv run ruff format --check .
uv run alembic upgrade head                          # bring the schema up to date
uv run alembic check                                 # models and migrations match
uv run uvicorn app.main:app --reload --port 8000     # needs DB and agent (agent/AGENTS.md)
```

## Layout of `app/`

| Module | Content |
|---|---|
| `main.py` | `create_app(settings, agent_transport)`; `lifespan` puts engine, `AgentClient`, `InsightsService` on `app.state` |
| `routers/` | one `APIRouter` per area, prefix `/api` |
| `schemas.py` | API contract with the frontend; models inherit `CamelModel` (camelCase JSON) |
| `models.py` | tables (SQLAlchemy 2, `Mapped[...]`) |
| `security.py` | password hashing, sessions, `CurrentUser`, `OriginCheckMiddleware`, login rate limit |
| `db.py` | `DbSession` (one session per request) |
| `agent_client.py` | HTTP client for the agent service |

Rules:
- Protected endpoints take `user: CurrentUser`; always filter data to the current user.
- The backend reads profile and enabled services from the DB, never from the request.
- End the DB transaction with `await db.commit()` before calling the agent; LLM answers take time.
- Catch agent failures as `AgentError` and re-raise them as `HTTPException`.
- IDs (`ServiceId`, `Position` …) are `Literal` aliases in `schemas.py` and must match
  `agent/agent_service/schemas.py` and `frontend/src/data/`.

## If-then

**New endpoint**
1. Test with `TestClient` (fixture `client`, helper `register()` from `tests/conftest.py`).
2. Request/response model in `schemas.py` (`CamelModel`), route in the matching `routers/*.py`.
3. Include a new router in `create_app` via `app.include_router(...)`.

**Change the DB schema** (ask first)
1. Update `models.py`.
2. Generate a migration: `uv run alembic revision --autogenerate --rev-id 0003 -m "<topic>"`
   (sequential numbers like `0001_…`, `0002_…`) and review the generated file. <!-- TODO prüfen -->
3. `uv run alembic upgrade head` and `uv run alembic check` must pass.
   In Docker the `migrate` service runs migrations before the backend starts.

**Change the agent contract**: change `app/agent_client.py`, `FakeAgent` in `tests/conftest.py`
and `agent/agent_service/schemas.py` together.

## Tests

- Real test DB: the `make_client` fixture recreates the schema before each test.
- The agent service is replaced by `FakeAgent` (`httpx.MockTransport`), which records requests
  (`agent.last`) and can simulate failures (`fail_with`, `down`).
- Build the app in tests only via `create_app(settings=..., agent_transport=...)`.
