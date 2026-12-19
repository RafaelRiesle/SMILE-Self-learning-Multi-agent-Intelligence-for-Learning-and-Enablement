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
make test-db         # from repo root: starts db on 127.0.0.1:5432, creates smile_test
make check-backend   # from repo root: all checks below incl. alembic, URL built from .env
uv run python -m scripts.reset_test_db              # empty the test schema (only *_test on localhost)
SMILE_TEST_DATABASE_URL=postgresql+asyncpg://smile:<POSTGRES_PASSWORD>@localhost:5432/smile_test uv run pytest
uv run ty check && uv run ruff check . && uv run ruff format --check .
uv run alembic upgrade head                          # bring the schema up to date
uv run alembic check                                 # models and migrations match
uv run pytest tests/contracts                        # contract tests, no DB (make check-contracts)
uv run python -m scripts.export_openapi              # rewrite openapi.json from create_app
uv run python -m scripts.admin make-admin <email>    # make a registered person admin (audited, actor_id NULL)
# in the container (no uv there): docker compose exec backend python -m scripts.admin make-admin <email>
uv run uvicorn app.main:app --reload --port 8000     # needs DB and agent (agent/AGENTS.md)
```

## Rules

- `app/schemas.py` is the API contract with the frontend; models inherit `CamelModel`
  (camelCase JSON). The contract with the agent is `agent/agent_service/schemas.py`.
- After changing `app/schemas.py`, run `uv run python -m scripts.export_openapi` and commit `backend/openapi.json` in the same PR;
  then run `make check-frontend`, whose `e2e/contract.spec.js` checks the mock API against it.
- Security rules (`CurrentUser`, data from the DB, not the request): root `AGENTS.md`, "Boundaries".
- Admin endpoints take `admin: CurrentAdmin` (403 „Nur für Admins.“). Change admin roles and grants only through
  `UserAdministration` in `app/admin.py`, which writes one `admin_audit_log` row per changed value.
- Whether a person may use a data source is decided only by `ServiceAccess` in `app/access.py`; `/api/services`,
  `/api/me` and `/api/chat` use it. Take it as `access: Access` before `CurrentUser` and `DbSession`, so the catalog
  fetch holds no DB connection. Never pass `user.enabled_services` to the agent directly, only `access.usable(user)`.
- Names, `reads` texts, order and categories of data sources come from the agent's `GET /services`, cached by
  `ServiceCatalog` (`app/catalog.py`: 5 minutes, 30 seconds after a failure). Public means the agent says `public`
  and the id is not in `WORK_DATA_SERVICES`; a source missing from the catalog always needs a grant. Keep no label
  list of your own.
- End the DB transaction with `await db.commit()` before calling the agent; LLM answers take time.
- Microsoft (ADR 0006): store refresh tokens only encrypted through `TokenCipher` (`app/microsoft.py`); never log a
  token, a Graph answer or Microsoft's error text, only the user id. Graph is read only by `BriefingWatcher`
  (`app/briefings.py`) and only for sources `ServiceAccess.usable` returns.
- Catch agent failures as `AgentError` and re-raise them as `HTTPException`.
- IDs (`Position`, `ServiceCategory` …) are `Literal` aliases in `schemas.py` and must match
  `agent/agent_service/schemas.py` and `frontend/src/data/` (checked by `tests/contracts/test_contract_ids.py`).
  `ServiceId` and `WorkDataServiceId` are checked strings (ADR 0005): the known ids are the `frozenset`s
  `SERVICE_IDS` and `WORK_DATA_SERVICES` (work data sources that need an admin's grant, ADR 0003; a subset of
  `SERVICE_IDS`). They must match `SERVICE_IDS` and `SERVICE_CATALOG` (`agent_service/catalog.py`) in the agent and
  `SERVICES` and `WORK_DATA_SERVICES` in the frontend's e2e mock `frontend/e2e/mockApi.js` (checked by
  `tests/contracts/test_contract_ids.py`; the app itself takes them from `GET /api/services`). The mock's answers
  are checked by `frontend/e2e/contract.spec.js`. `AuditAction` is backend-only.

## If-then

**New endpoint**

1. Test with `TestClient` (fixture `client`, helper `register()` from `tests/conftest.py`).
2. Request/response model in `schemas.py` (`CamelModel`), route in the matching `routers/*.py`.
3. Include a new router in `create_app` via `app.include_router(...)`.

**Change the DB schema** (ask first)

1. Update `models.py`.
2. Generate a migration: `uv run alembic revision --autogenerate --rev-id 0007 -m "<topic>"`
   (sequential numbers like `0001_…`, `0002_…`) and review the generated file.
3. `uv run alembic upgrade head` and `uv run alembic check` must pass.
   In Docker the `migrate` service runs migrations before the backend starts.

**Change the agent contract**: change `app/agent_client.py`, `FakeAgent` in `tests/conftest.py`
and `agent/agent_service/schemas.py` together; `tests/contracts/test_agent_contract.py` checks them.

## Tests

- Real test DB: the `make_client` fixture recreates the schema before each test (`create_all`), so
  `make check-backend` empties it with `scripts/reset_test_db.py` before alembic runs.
- The agent service is replaced by `FakeAgent` (`httpx.MockTransport`), which records requests
  (`agent.last`) and can simulate failures (`fail_with`, `down`).
- Microsoft sign-in and Graph are replaced by `FakeMicrosoft` (`microsoft_transport`); `connect_microsoft()` runs
  the sign-in, `client.portal.call(client.app.state.briefings.check_all)` runs one check.
- Build the app in tests only via `create_app(settings=..., agent_transport=..., microsoft_transport=...)`.
