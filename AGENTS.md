# AGENTS.md – smile

smile is a personal AI learning companion: users sign in, chat with a Pydantic AI agent
(DeepSeek) and connect read-only data sources (Jira, Confluence, Artificial Analysis) via MCP.
Runs on Docker Compose; Coolify deploys `main`.

The nearest AGENTS.md wins: `agent/AGENTS.md`, `backend/AGENTS.md` and `frontend/AGENTS.md`
extend this file.

## Architecture

```
Browser ─► web (nginx + React) ─/api─► backend (FastAPI) ─X-Agent-Token─► agent (Pydantic AI)
                                          │                                 ├─► mcp-jira, mcp-confluence (read-only)
                                          ▼                                 └─► DeepSeek API, Artificial Analysis MCP
                                   db (PostgreSQL 17) ◄── migrate (once: alembic upgrade head)
```

The agent is stateless: the backend loads the history from PostgreSQL and sends it with every request.

## Commands

Requirements: `uv`, Node.js 22, Docker. Each service has its own dependencies; run commands in
the service folder.

| Purpose | `agent/` and `backend/` | `frontend/` |
|---|---|---|
| Setup | `uv sync` | `npm ci` |
| Tests | `uv run pytest` | `npm run test:e2e` |
| Type check | `uv run ty check` | – |
| Lint | `uv run ruff check .` | `npm run lint` |
| Format | `uv run ruff format .` | – |
| Build | – | `npm run build` |

Whole system (repo root, needs `.env`, see below):

```bash
cp .env.template .env               # fill in values
docker compose config               # validate compose file and .env
docker compose up -d --build        # build and start everything -> http://localhost:8080
docker compose logs -f agent        # logs of one service <!-- TODO prüfen -->
docker compose down                 # stop; data stays in volume db-data <!-- TODO prüfen -->
```

`docker-compose.override.yaml` is loaded automatically in local runs and binds `db` to
`127.0.0.1:5432` and `mcp-jira` to `127.0.0.1:9001`.

## Workflow

1. Branch off `dev`: `git switch dev && git pull && git switch -c AGALL-<ticket>-<topic>`.
2. Write a test that shows the new behavior or the bug, and watch it fail.
3. Implement until the test passes.
4. Run every check from the table above in the affected service; all must pass.
5. Commit with Conventional Commits: `feat|fix|chore|docs|refactor|test: short description`.
6. Open a PR into `dev`. A release is a PR `dev` → `main`; `main` goes live immediately.

## Python rules (`agent/`, `backend/`)

- **OOP:** put logic in classes with exactly one responsibility (agent, tool, service, client).
  Shared behavior goes into base classes; variants inherit.
- **Dependencies** (settings, clients, DB session, model) are passed via the constructor or
  `create_app(...)`. Call `get_settings()` only in `create_app` and scripts.
- **Stateless:** no conversation or user state in instance attributes.
- **Data across module boundaries** as Pydantic models or `@dataclass`, never loose `dict`s.
- **Docstrings:** every new or changed public class, method and function gets a one-line English
  docstring in the imperative that states WHAT/WHY and ends with a period:
  `"""Return all tickets currently in progress."""`. Comments only for non-obvious decisions,
  in English.
- **Text for users and the LLM** (prompts, error messages) stays German, informal "du".
- **Type hints** on every parameter and return value, including `-> None`. Modern syntax
  (`list[str]`, `X | None`). IDs use the `Literal` aliases from `schemas.py` (`ServiceId`,
  `Position` …), not `str`. `Any` only at external boundaries, with a comment.
- **Formatting:** ruff, 120 characters, single quotes (config in `pyproject.toml`; it overrides
  `CONTRIBUTING.md`).
- **Tests first.** Every new class, tool and endpoint gets at least one test; every bug fix gets a
  regression test. New test files mirror the source path
  (`agent_service/agents/smile.py` → `tests/agents/test_smile.py`); test names follow
  `test_<behavior>_<expectation>`. Unit tests run without network and without API keys.

## Boundaries

**Always**
- Before every PR: tests, `ty check`, `ruff check`, `ruff format` or `lint`/`build` in the affected service.
- Add dependencies only via `uv add [--dev]` or `npm install [-D]`; never edit lockfiles by hand.
- Check new files with `git status`: the Python `.gitignore` also matches folders such as
  `parts/`, `lib/`, `build/`.

**Ask first**
- Adding a dependency.
- Changing the DB schema (new Alembic migration).
- `docker-compose*.yaml`, ports, networks, `nginx.conf`.
- Switching LLM provider, default model or framework.
- Enabling MCP tools (`ENABLED_TOOLS`, `READ_ONLY_SERVICES`, `READ_ONLY_ALLOWLIST`).
- Running scripts that make real, paid LLM calls (`check_insights`).

**Never**
- Commit, log or print secrets in error messages; `.env` stays local.
- Write access to Jira/Confluence: never weaken `READ_ONLY_MODE`, `SMILE_MCP_READ_ONLY` or the
  `readOnlyHint` filter.
- Publish ports of `backend`, `agent`, `mcp-*` or `db`; only `web` has a port.
- Secrets as build args or in Dockerfiles; they are provided at runtime only.
- Bypass or disable login, the origin check or `X-Agent-Token`.
- Push directly to `main` or `dev`.

## Configuration and secrets

Environment variables only. Template: `.env.template` (repo root, for Docker Compose). Compose
passes values to the services as `SMILE_*`; services read them via `pydantic-settings`
(`agent/agent_service/settings.py`, `backend/app/settings.py`). For runs without Docker each
Python service has its own `.env.example`.

**New variable:**
1. Add it to `.env.template` without a value (never put example values for secrets).
2. Add a field to the service's `Settings` class.
3. Add it under the service's `environment:` in `docker-compose.yaml` (`SMILE_<NAME>: ${<NAME>}`).
4. Add it to the service's `.env.example`.
5. Note in the PR: "Set in Coolify: `<NAME>`".

## Deployment

Coolify deploys `main` automatically from `docker-compose.yaml` (build pack "Docker Compose").
Only `web` has a domain. Secrets live in Coolify and are available at runtime only, not during
the build. A build only sees committed files. <!-- TODO prüfen: baut Coolify aus einem frischen Git-Clone? -->

## References

- Agent endpoints and contract: `agent/README.md`
- Frontend structure, Figma mapping, assets: `frontend/README.md`
- Commit types: `CONTRIBUTING.md`

## Maintenance

- Add a rule when an agent had to be told the same thing twice.
- Remove a rule when it is outdated or followed anyway.
- Add commands only after running them.
- Review changes to AGENTS.md like code.
