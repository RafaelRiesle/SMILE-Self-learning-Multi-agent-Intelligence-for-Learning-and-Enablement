# SMILE – Backend (FastAPI + PostgreSQL)

API for the frontend: login, profile, chat history and the home page overview. It stores everything in PostgreSQL and
calls the agent service for AI answers (header `X-Agent-Token`, see `../agent/README.md`). The browser reaches it only
through `web` (nginx) under `/api`.

| Endpoint                                                  | Purpose                                                   |
| --------------------------------------------------------- | --------------------------------------------------------- |
| `POST /api/auth/register`, `/login`, `/logout`            | account and login (httpOnly cookie)                       |
| `GET /api/me`, `PATCH /api/me`                            | profile, enabled services, notification settings          |
| `POST /api/methods/applied`                               | mark a suggested method as applied                        |
| `POST /api/chat`                                          | send a message; the backend adds history and profile      |
| `GET /api/conversations`, `GET`/`DELETE /api/conversations/{id}` | chat history of the current user                   |
| `GET /api/insights`                                       | home page overview (KI-Kompass)                           |
| `GET /api/services`                                       | data sources: reachable by the agent, granted to the current user (login required) |
| `GET /api/admin/users`, `PATCH /api/admin/users/{id}`     | user management for admins: admin role and work data grants, each change in `admin_audit_log` |
| `GET /api/health`                                         | health check                                              |

The full contract is `openapi.json` (generated from `app/schemas.py`); the frontend's mock API is checked against it.

## Run locally (in `backend/`)

Commands, checks and rules: `AGENTS.md` in this folder. The short version:

```bash
uv sync
make test-db                                       # from repo root: start PostgreSQL, create smile_test
cp .env.example .env                               # values for a run without Docker
uv run alembic upgrade head                        # bring the schema up to date
uv run uvicorn app.main:app --reload --port 8000   # needs the agent on port 8001
```

To run the whole system instead, use `make up` in the repo root (see `../AGENTS.md`, "Commands").

## What happens where

```
backend/
├── app/
│   ├── main.py           # create_app(): routers, /api/health, /api/services
│   ├── routers/          # one module per area: auth, me, chat, conversations, insights, admin
│   ├── access.py         # which data sources a person may use (work data only with an admin's grant)
│   ├── admin.py          # admin role and grants, one audit row per change (used by routers/admin.py, scripts/admin.py)
│   ├── schemas.py        # API contract with the frontend (camelCase JSON)
│   ├── models.py         # SQLAlchemy tables
│   ├── db.py             # async engine and session
│   ├── security.py       # password hashing, session cookie, origin check
│   ├── agent_client.py   # HTTP client for the agent service
│   ├── history.py        # loads the stored agent turns sent to the agent as history
│   ├── insights.py       # home page overview: cached, refreshed in the background
│   ├── stats.py          # KI-Kompass: methods applied this week
│   └── settings.py       # SMILE_* environment variables
├── alembic/versions/     # database migrations (0001_…, 0002_…)
├── scripts/              # export_openapi, reset_test_db, admin (make-admin)
├── tests/                # pytest against a real test DB; contracts/ runs without DB
└── openapi.json          # generated, committed
```

- **Data per user:** protected endpoints take the current user from the login cookie and read profile and enabled
  services from the database, never from the request.
- **Agent calls:** the backend ends the DB transaction before calling the agent, because LLM answers take time.
  Agent failures become German error messages for the user.
