# AGENTS.md – smile

smile is a personal AI learning companion: users sign in, chat with a Pydantic AI agent
(DeepSeek) and connect read-only data sources (Jira, Confluence, Artificial Analysis) via MCP.
Runs on Docker Compose; Coolify deploys `main`.

The nearest AGENTS.md wins: `agent/AGENTS.md`, `backend/AGENTS.md` and `frontend/AGENTS.md`
extend this file. Rules that must hold in every tool (security, "Ask first", "Never") live here.

## Architecture

```
Browser ─► web (nginx + React) ─/api─► backend (FastAPI) ─X-Agent-Token─► agent (Pydantic AI)
                                          │                                 ├─► mcp-jira, mcp-confluence (read-only)
                                          ▼                                 └─► DeepSeek API, Artificial Analysis MCP
                                   db (PostgreSQL 17) ◄── migrate (once: alembic upgrade head)
```

The agent is stateless: the backend loads the history from PostgreSQL and sends it with every request.

## Commands

Requirements: macOS or Linux (on Windows: WSL 2; PowerShell is not supported), `git`, `make`, `uv`,
Node.js 22 (`.nvmrc`), Docker. Quick start in the repo root; checks per service are in the table below.

```bash
make doctor    # check tools, Docker and .env; names the fix for anything missing
make setup     # uv sync, npm ci, Playwright browser; creates .env from .env.template if missing
make test-db   # start db, create smile_test for backend tests
make check     # all checks below; one part: check-hooks, check-contracts, check-agent, check-backend, check-frontend
make up        # whole system -> http://localhost:8080; logs: docker compose logs -f agent <!-- TODO prüfen -->
make down      # stop; data stays in volume db-data (`down -v` deletes it) <!-- TODO prüfen -->
```

| Purpose        | `agent/` and `backend/`                                  | `frontend/`                                |
| -------------- | ------------------------------------------------------------ | -------------------------------------------- |
| Setup          | `uv sync`                                                  | `npm ci`                                   |
| Tests          | `uv run pytest`                                            | `npm run test:e2e`                         |
| Contract tests | `uv run pytest tests/contracts` (`backend/` only, no DB) | `npx playwright test e2e/contract.spec.js` |
| Type check     | `uv run ty check`                                          | –                                           |
| Lint           | `uv run ruff check .`                                      | `npm run lint`                             |
| Format         | `uv run ruff format .`                                     | –                                           |
| Build          | –                                                           | `npm run build`                            |

`make up` also loads `docker-compose.dev.yaml`: it publishes `web` on `${WEB_PORT:-8080}` and binds `db` (5432)
and `mcp-jira` (9001) to `127.0.0.1`. `docker-compose.yaml` alone is what Coolify deploys and publishes no ports.

## Workflow

1. Branch off `dev`: `git switch dev && git pull && git switch -c AGALL-<ticket>-<topic>`.
2. Write a test that shows the new behavior or the bug, and watch it fail.
3. Implement until the test passes.
4. Run every check from the table above in the affected service; all must pass.
5. Commit with Conventional Commits: `feat|fix|chore|docs|refactor|test: short description`.
6. Open a PR into `dev`. If the ticket names a feature branch (`feature/<topic>`, section „Ziel-Branch“), branch off
   and open the PR into that branch instead; it goes into `dev` with its own PR once the epic is done.
   A release is a PR `dev` → `main`; `main` goes live immediately.

## Ticket levels

Read the Jira ticket first (Atlassian MCP; the ticket ID is in the branch name). New tickets have a part 2
„Details für die Umsetzung“. If it has a parent or epic, read only the parent's goal and order of steps, not its
other children. If it has an "is blocked by" link to a ticket that is not done, stop before implementing:
name the blocker and continue only if the user confirms.

- **Level 3:** the change touches anything under "Ask first", `*/schemas.py`, `backend/app/models.py` or
  `agent/agent_service/instructions.py`. Before writing code, write `changes/AGALL-<n>-<topic>.md` from
  `changes/TEMPLATE.md` and the ticket's „Hinweise für die Change Spec“ (check vs. code); show it, await approval.
- **Level 2:** new behavior inside one service. Show a plan and wait for approval.
- **Level 1:** typo, styling, config value. Implement directly.

If a level-2 task turns out to need a level-3 file, stop and say so.
Derive assumptions about another service only from its `schemas.py`, never from its other code.

## Ticket size

One ticket has one goal you can state in one sentence and fits into one session. If it does not,
propose a split into sub-tickets under a parent ticket.
If the work spans several services, the first sub-ticket is a small level-3 ticket for the
contract only (e.g. `models.py`, `schemas.py`, `openapi.json`, a stub in `e2e/mockApi.js`);
the per-service level-2 tickets are "blocked by" it and run in parallel once it is merged into `dev`.
If a level-2 task cannot be finished in this session, put the approved plan as a checklist into the draft PR and
tick it off; a new session starts with the ticket and that PR (level 3: the change spec's tasks).

## Tools

These rules apply to every AI tool (Claude Code 2.1.283 or later, see ADR 0001; T3 Code; Antigravity). Claude Code
enforces some via `.claude/settings.json` and hooks (format on edit, `scripts/agent-quick-check.sh` on stop); in it,
`/work AGALL-<n>` runs workflow steps 1–5 and `/finish` step 6. Other tools (T3 Code with Antigravity, Gemini): follow
the steps in `.claude/skills/work/SKILL.md` and `.claude/skills/finish/SKILL.md` manually; mind "Ask first" and level 3.

## Language

Everything in the repository is English: code, comments, docstrings, commits, PR descriptions,
AGENTS.md, specs, ADRs, templates and skills. Exception: text for users and for the LLM
(prompts, error messages) stays German, informal "du". Human-facing docs (Confluence) and Jira tickets are German.

## Done means

1. All checks of the affected services pass (table above).
2. If a rule, command or contract changed, the nearest AGENTS.md is updated in the same PR.
3. Never change expected values in tests or evals just to make them pass.
   If you change one for a real reason, list it with the reason in the PR description.
4. PR description in plain English for teammates who rarely code:
   what changed, how to try it, what reviewers should check.
5. Level 3: move the change spec to `changes/archive/` in the same PR, before merge.
6. Review by the independent sub-agent `.claude/agents/code-reviewer.md` (other tools: its prompt in a new session),
   never `/code-review` inline: required for levels 2/3, optional for 1; result, commit and model go into the PR. The
   author merges once checks are green; for level 3 or changes to `AGENTS.md`/`.claude/`, ask the second person first.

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
- **Type hints** on every parameter and return value, including `-> None`. Modern syntax
  (`list[str]`, `X | None`). IDs use the aliases from `schemas.py` (`Position`, `ServiceId` …), not `str`;
  they are `Literal`s, except `ServiceId` and `WorkDataServiceId`, which are checked strings (ADR 0005).
  `Any` only at external boundaries, with a comment.
- **Formatting:** ruff, 120 characters, single quotes (config in `pyproject.toml`).
- **Tests first.** Every new class, tool and endpoint gets at least one test; every bug fix gets a
  regression test. New test files mirror the source path
  (`agent_service/agents/smile.py` → `tests/agents/test_smile.py`); test names follow
  `test_<behavior>_<expectation>`. Unit tests run without network and without API keys.

## Boundaries

**Always**

- Before every PR: `make check-<service>` for each changed service, `make check-hooks` for `scripts/`, `make check-contracts` always. CI (`.github/workflows/ci.yml`) runs on PRs into `dev`, `main` and `feature/**` with the same targets for what a PR changes (`contracts` on every PR); all of them if `Makefile`, `scripts/` or `.github/workflows/` change.
- Add dependencies only via `uv add [--dev]` or `npm install [-D]`; never edit lockfiles by hand.
- Product boundary (`docs/adr/0003-product-boundary.md`): every feature belongs to one of its five categories.
  Features that use work data (`jira`, `confluence`, `outlook`, `calendar`) must be off by default and only admins
  may enable them per person and data source (the backend enforces this in `backend/app/access.py`). Execute features are
  not built; each needs its own ADR first.
- Check new files with `git status`: the Python `.gitignore` also matches folders such as `lib/` or `build/`.
- Backend: protected endpoints take `user: CurrentUser` and filter all data to the current user;
  profile and enabled services come from the DB, never from the request.
- Agent: instructions contain only fixed texts from `instructions.py`; profile values arrive as IDs, the only
  free text is the name (max. 60 characters). The agent gets MCP toolsets only for enabled services.
- Frontend: login uses an httpOnly cookie; the frontend never sees or stores a token, and nothing
  login-related goes into `localStorage`.

**Ask first**

- Adding a dependency.
- Changing the DB schema (new Alembic migration).
- `docker-compose*.yaml`, ports, networks, `nginx.conf`.
- Switching LLM provider, default model or framework.
- Enabling MCP tools (`ENABLED_TOOLS`; `read_only_service`, `read_only_allowlist` in the agent's service catalog).
- Running scripts that make real, paid LLM calls (`check_insights`).
- Changes under `.claude/`, to `.mcp.json` or to CI files (`.github/workflows/`); they affect the whole team.

**Never**

- Commit, log or print secrets in error messages; `.env` stays local.
- Write access to Jira/Confluence: never weaken `READ_ONLY_MODE`, `SMILE_MCP_READ_ONLY` or the
  `readOnlyHint` filter.
- Publish ports of `backend`, `agent`, `mcp-*` or `db` in `docker-compose.yaml`; only `web` is
  reachable from outside. `docker-compose.dev.yaml` binds `db` and `mcp-jira` to `127.0.0.1` only.
- Secrets as build args or in Dockerfiles; they are provided at runtime only.
- Bypass or disable login, the origin check or `X-Agent-Token`.
- Push directly to `main` or `dev`.
- Create `CLAUDE.md`, `CLAUDE.local.md` or `GEMINI.md` anywhere; Claude Code would stop reading AGENTS.md.
- Put server credentials, VPN data or SSH keys into a chat or a file, or connect to the university server.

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
the build. A build only sees committed files. 

## Github

GitHub enforces via rulesets that changes to** **`dev`,** **`main` and** **`feature/**` can only be merged through pull requests with passing CI checks. For** **`main`, an additional approval from a second person is required.

## References

- Agent endpoints and contract: `agent/README.md`
- Frontend structure, Figma mapping, assets: `frontend/README.md`
- Commit types: `CONTRIBUTING.md`; tickets: `.claude/skills/ticket/SKILL.md` (`/ticket`); vague idea: suggest `/explore`
- Active change specs: `changes/` (template `changes/TEMPLATE.md`, finished specs in `changes/archive/`)
- Architecture decision records: `docs/adr/`
- Workflow background for humans (German): Confluence "AI Coding Workflow – smile" 

## Maintenance

- Add a rule when an agent had to be told the same thing twice.
- Remove a rule when it is outdated or followed anyway.
- Add commands only after running them.
- Review changes to AGENTS.md like code.
- Run `/doctor prompt-audit` in Claude Code once per sprint and turn findings into tickets.
