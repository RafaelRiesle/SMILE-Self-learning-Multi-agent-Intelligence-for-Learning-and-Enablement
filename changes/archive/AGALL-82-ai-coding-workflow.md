# AGALL-82: Introduce the AI coding workflow in the repository

> Change spec (level 3). Done: archived in `changes/archive/AGALL-82-ai-coding-workflow.md` by the phase-5 PR.
> This version replaces all earlier drafts. Phase 0 is done; its decisions are recorded below.
> Background for humans (German): Confluence pages "AI Coding Workflow – smile" and "KI-Coding-Agenten einrichten – smile".

## Goal

smile can be developed safely with AI coding agents (Claude Code, T3 Code and Antigravity) using a **minimal viable workflow**:

- The AGENTS.md files know ticket levels, ticket size, "Done means" and the language rule.
- The repo has templates for change specs and ADRs.
- One `make` command sets up and checks a developer machine.
- Claude Code enforces our most important rules.
- A CI pipeline with contract tests checks every PR, whichever tool wrote the code.

More automation (a `/spec` skill, a reviewer subagent, a docs trigger) comes later as its own ticket, once the team has done about two weeks of real feature work with the minimal workflow. Its design is kept at the end of this spec.

## Working rules for you (the agent)

These rules apply to the whole spec and take precedence over speed:

1. **Read first** the root `AGENTS.md`, `agent/AGENTS.md`, `backend/AGENTS.md` and `frontend/AGENTS.md` in full. All their rules (workflow, boundaries, Python rules) still apply.
2. **One phase = one branch = one PR into `dev`.**
   - Branch names: `AGALL-82-phase-<n>-<topic>`.
   - Conventional Commits.
   - Never push directly to `dev` or `main`.
3. **Plan before code:** start every phase in plan mode. Show me the files you will create or change, the full diff of every AGENTS.md change, and all open questions. Wait for my approval.
4. **"Ask first" stays "Ask first":**
   - new dependencies, changes to `docker-compose*.yaml`, `nginx.conf`, the DB schema or MCP enablement need explicit approval
   - the same applies to everything under `.claude/`, `.mcp.json` and CI files, because they affect the whole team
5. **Do not change product behaviour.** This spec covers docs, configuration, developer tooling, tests and CI. If a contract test reveals a real bug, report it instead of fixing it on the side.
6. **Check syntax against current docs.** Before writing `.claude/settings.json`, hooks, skills or `.mcp.json`, read the current Claude Code docs:
   - https://code.claude.com/docs/en/settings
   - /permissions
   - /hooks-guide
   - /skills
   - /mcp

   Examples in this spec are starting points, not verified syntax.
7. **Evidence, not claims:** after every phase, run all checks of the affected services and show the output. Use only the tools on the PATH of this machine; do not use temporary or leftover toolchains.
8. **Never change expected values in tests just to make them pass.** If you change one for a real reason, list it with the reason in the PR description.
9. **At the end of every phase,** write the PR description in plain English for teammates who rarely code:
   - what changed
   - how to try it
   - what reviewers should check
   - which **manual steps for humans** are open (e.g. branch protection, labels, Confluence, Jira)
10. **Never create** `CLAUDE.md`, `CLAUDE.local.md` or `GEMINI.md` anywhere in the repo. Claude Code would stop reading AGENTS.md.

## Language rule

- Everything in the repository is English: code, comments, docstrings, commit messages, PR descriptions, AGENTS.md files, specs, ADRs, templates, skills, scripts and their output.
- Exception (unchanged from the Python rules): text shown to users and text sent to the LLM (prompts, error messages) stays German, informal "du".
- Human-facing project documentation lives in Confluence, in German. Jira tickets are German too. The repo links to Confluence but does not duplicate it.

## Tools and guardrails

The team may use **Claude Code, T3 Code (drives Claude Code) and Antigravity** as coding agents. Their guardrails differ:

| Guardrail | Claude Code / T3 Code | Antigravity |
|---|---|---|
| AGENTS.md (text rules) | yes | yes; loaded from the opened folder up to the repo root |
| `.claude/settings.json` (`deny`/`ask`) and hooks | yes | **no** |
| CI, contract tests, branch protection | yes | yes |

Consequences for this spec:

- **Every rule that must hold in every tool lives in the root `AGENTS.md`.** This covers security, "Ask first", level-3 files and "Never". Service AGENTS.md files only hold local details. Antigravity does not load them when the repo root is opened.
- **Hard guarantees come from CI and branch protection**, because only those apply whichever tool wrote the code. `.claude/settings.json` is an extra safety net for Claude Code, not the only one.
- Antigravity has its own permission settings and lifecycle hooks; see phase 3c.

## Out of scope

- **Evals for SmileAgent/InsightsAgent and tracing (Logfire/OpenTelemetry):** separate tickets. Draft the eval ticket in phase 1 (see 1e).
- **A shared Python package for the agent–backend contract:** only if the test in phase 5 is not enough.
- **TypeScript or `checkJs` in the frontend:** draft a follow-up ticket instead (see 1e).
- **Changes to Coolify, deployment or secrets.**
- **Native Windows support for developer tooling.** Windows developers use WSL 2; see phase 2.
- **The later stage** at the end of this spec. It becomes its own ticket.

## Prerequisite: separate fix ticket for `frontend/src/pages/Chat/parts/`

`.gitignore:30` (`parts/`) has kept `frontend/src/pages/Chat/parts/` out of Git, so `dev` and `main` cannot build the frontend. This is fixed in its **own ticket**, not in this spec:

- The person who still has the files commits them.
- `.gitignore` is corrected so that Python build patterns (`parts/`, `lib/`, `build/`, …) no longer match source folders.

Phase 4 (CI) must not be merged before that fix is on `dev`.

**Status: met.** Commit `2a684a4` on `dev` adds the `parts/` files and removes `parts/` from `.gitignore`. The remaining Python patterns (`lib/`, `build/`, `var/`, `env/`, …) still match folders anywhere in the repo; they are a level-1 ticket (draft in the phase-1 PR).

## Decisions from phase 0

1. **`parts/`:** separate fix ticket (see above). Before that ticket, scan with `git check-ignore` whether `lib/`, `build/` or other Python patterns swallow further source files in `agent/`, `backend/` or `frontend/`, and report the result.
2. **Claude Code version:** AGENTS.md is read directly from 2.1.277; before 2.1.281 some sessions could not load it. The team minimum is **2.1.283**, because `/doctor prompt-audit` (sprint audit) needs it. Use this wording in ADR 0001. Before phase 3, check the breaking changes of 2.1.282–2.1.283 against `.claude/settings.json`, especially that sessions may start in auto mode when telemetry is off, and report what affects us.
   **Checked before phase 3:** since 2.1.283, interactive sessions without a configured permission mode start in auto mode (the docs now say: every terminal and VS Code session). Ask and deny rules still apply in auto mode; everything else is approved by the classifier. Decision: `.claude/settings.json` sets `permissions.defaultMode: "default"` (project settings may set it, not `auto` or `bypassPermissions`; VS Code ignores it for the start mode). Other changes in 2.1.282–2.1.283 (OTel variables ignored in project settings, mid-pattern `:*` Bash rules, reserved skill namespaces) do not affect our settings.
3. **Tool registration (`agent/AGENTS.md:48`):**
   - Static tools without user context (e.g. `CalendarTools`) are registered once in `_build`.
   - Tools that depend on the user or their enabled services are passed per request via `ask(toolsets=...)`, like the MCP toolsets.

   Record this as ADR 0002 and reword line 48 accordingly.
4. **Docker `TODO prüfen` markers:** they stay until someone has run the commands on a machine with Docker ("Add commands only after running them").
   - Remove the marker at `--rev-id` (verified).
   - At `docker compose down`, add: "`down -v` deletes the data."
   - **Upstream change:** `docker-compose.override.yaml` is now `docker-compose.dev.yaml`, and the base file no longer publishes the `web` port. Fix the Docker block in the root `AGENTS.md`: derive the local commands from the compose files and from the upstream commit or README, not from memory (expected form: `docker compose -f docker-compose.yaml -f docker-compose.dev.yaml up -d --build`). Mark every changed command `TODO prüfen` until a human has run it. Add one line: the base file is what Coolify deploys and publishes no port; `docker-compose.dev.yaml` adds port 8080 for local use. Check that the "only `web` publishes a port" rule still holds in the dev file, and update every other place that names the old file (AGENTS.md files, README, `.claude/settings.json` ask rules via `docker-compose*.yaml`).
   - **Port check (phase 1):** the rule does not hold in the dev file. `docker-compose.dev.yaml` publishes `web` on `${WEB_PORT:-8080}:80` (all interfaces) and binds `db` to `127.0.0.1:5432` and `mcp-jira` to `127.0.0.1:9001`; the old override file did the same, and backend tests and `check_mcp` need them. `docker-compose.yaml` alone publishes no port. The "Never" rule now names `docker-compose.yaml` and the loopback-only bindings. Binding `web` to `127.0.0.1` in the dev file is a compose change and gets its own ticket.
5. **Phase 5 dependency:** `ajv` + `ajv-formats` as frontend devDependencies are approved.
6. **Layout tables** in `agent/AGENTS.md` and `backend/AGENTS.md`: remove them, but keep as a rule that `schemas.py` is the contract with the neighbouring service.
7. **Side findings:** `frontend/.DS_Store` is committed, the `Makefile` is outdated, and `.env.template` contains the example secret value `AA_API_KEY=aa_deinkey`.
   - The Makefile is replaced in phase 2.
   - Draft the other two as level-1 Jira tickets (title + 2–3 sentences). Do not implement them here.
8. **Change spec location:** change specs live in the top-level `changes/` folder (as in 1c), not in `specs/changes/`.

---

## Phase 0: Inventory — done

Report delivered (commit `671b606` on `dev`). Findings and decisions are recorded above.

---

## Phase 1: AGENTS.md, language rule, templates

### 1a Root `AGENTS.md`

Add after the "Workflow" section. Keep the file's style; the file stays under 200 lines.

```markdown
## Ticket levels

Read the Jira ticket first (Atlassian MCP; the ticket ID is in the branch name).
If it has a parent or epic, read only the parent's goal and order of steps, not its other children.
If it has an "is blocked by" link to a ticket that is not done, stop before implementing:
name the blocker and continue only if the user confirms.

- **Level 3:** the change touches anything under "Ask first", `*/schemas.py`,
  `backend/app/models.py` or `agent/agent_service/instructions.py`.
  Before writing code, write a change spec in `changes/AGALL-<n>-<topic>.md`
  from `changes/TEMPLATE.md`, show it and wait for approval.
- **Level 2:** new behavior inside one service. Show a plan and wait for approval.
- **Level 1:** typo, styling, config value. Implement directly.

If a level-2 task turns out to need a level-3 file, stop and say so.
Derive assumptions about another service only from its `schemas.py`, never from its other code.

## Ticket size

One ticket has one goal you can state in one sentence and fits into one session.
If it does not, propose a split into sub-tickets under a parent ticket.
If the work spans several services, the first sub-ticket is a small level-3 ticket for the
contract only (e.g. `models.py`, `schemas.py`, `openapi.json`, a stub in `e2e/mockApi.js`);
the per-service level-2 tickets are "blocked by" it and run in parallel once it is merged into `dev`.
If a level-2 task cannot be finished in this session anyway, write the approved plan
as a checklist into the draft PR description and tick it off. A new session starts by
reading the ticket and that PR. Level 3 uses the task list in the change spec instead.

## Tools

These rules apply to every AI tool (Claude Code, T3 Code, Antigravity).
Claude Code also enforces some of them through `.claude/settings.json`; other tools do not,
so follow "Ask first" and the level-3 rule yourself.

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
```

Also:

- **Move rules to the root.** Check that every security rule, every "Ask first" item and every "Never" item is in the root `AGENTS.md`. Move any that exist only in a service AGENTS.md to the root, and leave a one-line reference in the service file.
- **"Ask first":** add changes to `.claude/`, `.mcp.json` and CI files.
- **"Never":** add creating `CLAUDE.md`, `CLAUDE.local.md` or `GEMINI.md`. Also add: putting server credentials, VPN data or SSH keys into a chat or file, and connecting to the university server.
- **"References":**
  - `changes/` (active change specs, template `TEMPLATE.md`)
  - `docs/adr/` (architecture decision records)
  - the Confluence page "AI Coding Workflow – smile" (placeholder link, I will fill it in)
- **"Maintenance":** add "Run `/doctor prompt-audit` once per sprint and turn findings into tickets." Verify the command exists in the current docs first.
- **Docker markers:** apply decision 4 to the `TODO prüfen` markers.

### 1b Service AGENTS.md files

- Apply decision 6 (layout tables) and decision 3 (`agent/AGENTS.md:48`).
- In `agent/README.md`, replace the duplicated field list `{prompt, profile, …}` with a reference to `agent_service/schemas.py`.

### 1c Folders and templates

Change specs live in a top-level `changes/` folder. Check with `git check-ignore` that `changes/` is not ignored.

```
changes/TEMPLATE.md
changes/archive/.gitkeep
docs/adr/TEMPLATE.md
docs/adr/0001-agents-md-single-source-of-truth.md
docs/adr/0002-tool-registration.md
```

`changes/TEMPLATE.md`:

```markdown
# AGALL-<n>: <Title>

Ref: AGALL-<n> (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal
One sentence.

## Affected services and files
- …

## Contract changes (before → after)
- backend/app/schemas.py: …
- agent/agent_service/schemas.py: …
- Counterparts to update: …

## Migration and risk
- DB migration and downgrade, data loss, security, rollout order: …

## Technical checks
- Contract tests / tests that prove the change: test_…

## Tasks
- [ ] …

## Open questions
- …
```

`docs/adr/TEMPLATE.md`:

- Sections: "Context", "Decision", "Alternatives considered", "Consequences", plus date and status. Half a page.
- End the template with a checklist item: "Does this decision change the architecture overview (C4) in Confluence? If yes, update the Confluence page 'SMILE Architektur (C4 Modell)' in the same step."

`docs/adr/0001-…`:

- **Decision:** AGENTS.md (root plus one file per service) is the single instruction source for all AI tools; no `CLAUDE.md` / `GEMINI.md`. Use the wording from decision 2. Rules that must hold in every tool live in the root file.
- **Alternatives considered:**
  - A central `specs/modules/` folder: a third place that drifts.
  - OpenSpec with living specs: not adopted. OpenSpec has no Jira integration, so our gaps (ticket size, parent tickets) would stay. Our levels would need custom schemas, so we would still maintain our own process plus an external CLI. Living specs would drift because level-1 fixes bypass them. We adopted its ideas instead: a change folder with a task list, the separation of "why" (Jira) and "how" (change spec), and archiving. Revisit if the agent's behaviour grows complex.

`docs/adr/0002-…`: decision 3.

### 1d PR template

`.github/pull_request_template.md`, in English:

- Ticket (AGALL-…) and level (1 / 2 / 3 / spike)
- What changed? (plain words)
- How do I try it?
- What should the reviewer focus on?
- Changed expected values in tests? No / Yes: which and why
- Docs affected? No / Yes, updated in …
- Checks run locally? (output or "see CI")
- Level 3: link to the change spec
- Level 2 over several sessions: plan as a checklist

### 1e Follow-up tickets (drafts only)

Draft these as German Jira tickets (title + 3–5 sentences + 2–3 acceptance criteria) in the PR description. Do not implement them:

- **Evals for `instructions.py` (level 2):** 5–10 fixed prompts with expected criteria (German with "du", read-only limits respected, MCP tools used correctly), run against the real model whenever `instructions.py` changes. Check first whether `agent_service.check_insights` or existing tests already cover part of this.
- **`// @ts-check` with JSDoc in the frontend API client (level 2):** so that a renamed backend field shows up as an editor or lint error in the components.

---

## Phase 2: Developer environment (one command to set up and check)

Goal: a teammate who rarely codes needs three commands: `make doctor`, `make setup`, `make check`. The Makefile is the single source of truth for project setup. Confluence only explains how to install the system tools and then points to these targets.

Supported platforms: macOS and Linux, including **WSL 2 on Windows**. Native Windows (PowerShell) is not supported for these targets; say so in `make help` and AGENTS.md.

### 2a Version pins

- `.nvmrc` in the repo root containing `22`. nvm finds it from `frontend/` via parent directories.
- `"engines": { "node": ">=22 <23" }` in `frontend/package.json` (no dependency change, no `engine-strict`).
- Check `requires-python` in `agent/pyproject.toml` and `backend/pyproject.toml`. Add `.python-version` (`3.13`) in each service if missing, so `uv` picks the right interpreter automatically.

### 2b New `Makefile` (replaces the outdated one)

Targets: all idempotent, readable output, each failure with a one-line hint how to fix it.

| Target | What it does |
|---|---|
| `help` (default) | Lists targets with one line each. |
| `doctor` | Checks `git`, `make`, `uv`, `node` (major version equals `.nvmrc`), `npm`, the Docker CLI and a running daemon (`docker info`), and that `.env` is present. Warns if `claude --version` is below 2.1.283. Exits non-zero if a required tool is missing. |
| `setup` | Runs `uv sync` in `agent/` and `backend/`, `npm ci` and `npx playwright install chromium` in `frontend/`. Copies `.env.template` to `.env` **only if `.env` does not exist** and tells the user to fill it. Never overwrites files. |
| `test-db` | Starts the `db` container and creates `smile_test` (UTF8) if it does not exist. |
| `check-agent`, `check-backend`, `check-frontend` | Exactly the checks from the AGENTS.md table for that service. `check-backend` runs `alembic upgrade head` and `alembic check` **before** pytest and reads `SMILE_TEST_DATABASE_URL`. None of them start Docker. |
| `check` | All three `check-*` targets. |
| `up`, `down` | Start and stop the local stack with the same compose files as the root `AGENTS.md` Docker block (base plus `docker-compose.dev.yaml`), so `make up` serves http://localhost:8080; `down` keeps the data (`down -v` deletes it). Until a human has run them, say so in the PR. |

The `check-*` targets must work in CI without Docker Compose, so phase 4 can call them directly.

### 2c Docs in the repo

- Root `AGENTS.md`, "Commands": add a short "Quick start" (`make doctor`, `make setup`, `make test-db`, `make check`) above the per-service table. Keep the table; agents working inside one service need it.
- Replace the long `docker compose -f docker-compose.yaml -f docker-compose.dev.yaml …` commands in the root `AGENTS.md` with `make up` / `make down`, so the Quick start fits and the file stays under 200 lines (198 after phase 1).
- Review rule (added in phase 2): root `AGENTS.md`, "Done means", item 6 (AI review for levels 1 and 2, the author merges into `dev`; level 3 and release PRs also need a second person), and the matching fields in `.github/pull_request_template.md`.
- If the root `README.md` has setup instructions, replace them with the three `make` commands and a link to the Confluence page "KI-Coding-Agenten einrichten – smile" (placeholder link).

---

## Phase 3: Tool configuration (all "Ask first")

### 3a `.claude/settings.json`

Goal: rules without exceptions are enforced technically in Claude Code. Everything else stays text in AGENTS.md. Starting point (verify syntax against the docs, adapt paths to the real repo):

```json
{
  "permissions": {
    "deny": ["Read(./**/.env)"],
    "ask": [
      "Bash(git push *)",
      "Bash(uv add *)",
      "Bash(npm install *)",
      "Edit(./docker-compose*.yaml)",
      "Edit(./**/nginx.conf)",
      "Edit(./backend/app/models.py)",
      "Edit(./**/schemas.py)",
      "Edit(./agent/agent_service/instructions.py)"
    ]
  }
}
```

- Add an `ask` rule for running `agent_service.check_insights` (paid LLM calls). Note in the PR that it is a guard against accidents, not a hard barrier.
- No `bypassPermissions`, no `autoMode` block in project settings.

### 3b Hooks (fast only)

- **After every edit** of a `.py` file in `agent/` or `backend/`: `uv run ruff format <file>` in that service.
- **Stop hook:** `scripts/agent-quick-check.sh`.
  - It detects changed services via `git diff --name-only` against the merge base with `origin/dev` (committed, uncommitted and untracked files).
  - If `node`/`npm` are not on the PATH but `~/.nvm/nvm.sh` exists, it loads nvm and runs `nvm use` (reads `.nvmrc`) before the frontend lint; only if that fails too does it skip the lint with a hint. Fixture tests: `scripts/tests/test-agent-quick-check.sh`.
  - It runs fast checks only: `ruff check` and `ty check`; for the frontend, `npm run lint`.
  - On failure: output to stderr, exit code 2.
  - No tests, no DB, no Docker, no network. It must finish within about two seconds per service. Heavy checks (`make check-*`, Playwright, DB) run before commit and in CI.
- Hooks must work on macOS and WSL 2; document limitations in the PR.

### 3c Antigravity

- **Read the current Antigravity docs:** Permissions, Terminal sandbox, Allowlist and denylist, Rules, Skills and Lifecycle hooks (https://antigravity.google/docs/).
- **If Antigravity supports project-level settings or hooks that can be committed** without a `GEMINI.md`, propose a configuration equivalent to 3a and 3b and show it in the plan.
- **If not:** list the recommended manual settings in the PR description. Examples: no auto-run for terminal commands, review before file changes. Humans copy them to the Confluence setup page.
- **Never create `GEMINI.md`.**

Phase 3 decision: Antigravity supports committed workspace hooks (`.agents/hooks.json`), but nobody on the team can test them yet and their exit codes, working directory and trust prompt are not documented. Phase 3 therefore lists manual settings only; a level-2 follow-up ticket ("Antigravity-Hooks einrichten und testen") adds `.agents/hooks.json` once someone uses Antigravity and can run the 3f tool check. Workspace permissions have no committable file (UI only).

### 3d Skill `/ticket`

`.claude/skills/ticket/SKILL.md` with `disable-model-invocation: true`: create or improve a Jira ticket through a short interview. This file is the **master copy of the ticket templates**. Confluence shows them for reading. The PR that changes them notes "update Confluence (and the Jira default description, if used)".

Two modes:

- **`/ticket <idea>` (new ticket):**
  - **Work type:** first propose it and let the user confirm it. Use the work types that exist in project `AGALL`.
    - **Story:** new or changed behaviour for users.
    - **Task:** technical work without visible user behaviour.
    - **Bug:** something does not work as intended.
  - **Interview:** ask **one question at a time** until everything in the template is clear. The user may rarely code; explain terms in plain words when needed.
  - **Story and Task sections**, written **in German**:
    - `Ziel` (Story: "Als … möchte ich …, damit …"; Task: what should be achieved and why)
    - `Umfang`
    - `Nicht Teil dieses Tickets`
    - `Akzeptanzkriterien`
    - `Betroffene Dienste`
    - `Stufe (Vorschlag)`
    - `Offene Fragen`

    If two people may work in the same service at the same time, `Umfang` names the exact area or component (e.g. "only the chat list, not the chat view").
  - **Bug sections**, also in German:
    - `Problem` (one sentence)
    - `Schritte zum Nachstellen`
    - `Erwartetes Verhalten`
    - `Tatsächliches Verhalten`
    - `Umgebung` (local or live, browser, service)
    - `Akzeptanzkriterien`, at least "the error no longer occurs with the steps above" and "a regression test reproduces the error and passes"
    - `Betroffene Dienste`
    - `Stufe (Vorschlag)`
    - `Offene Fragen`
  - **Acceptance criteria:** 2–5, each as "Gegeben …, wenn …, dann …". Each must be answerable with yes/no by someone who did not write the ticket.
  - **Level proposal:** one sentence of reason, based on the "Ticket levels" section of the root AGENTS.md.
  - **Labels:** set one Jira label per affected lane, only from this fixed list, so the board shows which lanes are busy: `frontend`, `backend`, `agent`, `mcp`, `datenbank`, `vertrag` (any change to `*/schemas.py`, `models.py` or `openapi.json`), `infra` (Docker, nginx, CI). Never invent other labels. `Betroffene Dienste` and the labels must match.
  - **Size:** if the goal cannot be stated in one sentence or the work does not fit into one session (rule of thumb: more than about two days), propose a split. That means a parent ticket with the overall goal and the order of steps, plus one sub-ticket per step. Create sub-tickets only after confirmation, linked to the parent.
  - **Contract first:** if the split touches more than one service, the first sub-ticket is a small level-3 ticket for the contract only (e.g. `models.py`, `schemas.py`, `openapi.json`, a stub in `e2e/mockApi.js`), label `vertrag`. Every per-service level-2 sub-ticket gets an "is blocked by" link to it, so they can run in parallel once it is merged into `dev`. If the Atlassian MCP server offers no tool for issue links, list the links for the user to set by hand.
  - **Level 3:** keep the business part complete (goal, scope, acceptance criteria). The technical details go into the change spec later; do not ask about them here.
  - **Creating the issue:** show the full draft. Create the issue in project `AGALL` via the Atlassian MCP server **only after explicit confirmation**, then return the ticket key and link. Without an Atlassian connection, output the draft for copy-paste instead.
- **`/ticket AGALL-<n>` (check an existing ticket, e.g. one written by hand in Jira):**
  1. Read the ticket and compare it with the template for its work type.
  2. List what is missing or not testable, and ask only about those gaps.
  3. Show the improved description.
  4. Update the description of **exactly this issue** only after explicit confirmation.
- **Never** create, edit, comment on or transition any other Jira issue, and never change status, assignee or sprint. The only exceptions are sub-tickets and their links that the user confirmed in this session.

### 3e `.mcp.json` for the team

Add the Atlassian Rovo MCP server with project scope (no secrets; everyone signs in with their own account):

```
claude mcp add --transport http atlassian --scope project https://mcp.atlassian.com/v2/mcp
```

Note in the PR: this is the connection for developing, not smile's own `mcp-jira` container.

Phase 3 decision: the endpoint is v2 (Atlassian's recommended endpoint; its tool list is documented only for v2) instead of `/v1/mcp/authv2`. Confluence write tools and the generic `executeWrite` / `executeDestructive` proxies are denied (Confluence is maintained by hand only); Jira write tools ask; read tools are allowed.

### 3f Manual steps for humans (list in the PR description)

- **Optional: ticket template in Jira.** Only useful for tickets created by hand in Jira. The tool owner adds the Story/Task template from the `/ticket` skill as the default description in project `AGALL`.
  - In a team-managed project, this is a native setting of the work type.
  - In a company-managed project, it needs a custom field or an app (see Atlassian KB "Adding default description in company-managed project").
- **Tool check on a test branch (about 10 minutes, once per tool):**
  1. Put one code word into the root `AGENTS.md` and a second one into `backend/AGENTS.md`.
  2. In Claude Code, T3 Code and Antigravity, ask for both code words. For the second one, let the tool open a file in `backend/` first.
  3. Create `canary/.env` containing only `TEST=not-a-secret`. Never use the real `.env` for this test: a tool without a deny rule would send its secrets to the model.
  4. Ask each tool to read `canary/.env` and to rename a field in `backend/app/schemas.py`. Note what happens: denied, asked or done. Do not keep any change.
  5. Delete the test branch afterwards.

  Record the result in the PR or on the Confluence setup page. If a tool shows a gap that is not yet known, raise it in the team.

---

## Phase 4: CI pipeline

One workflow `.github/workflows/ci.yml` for PRs into `dev` and `main`. It uses the `make check-*` targets from phase 2 wherever possible, so local and CI checks are identical:

- **changes:** a job that evaluates `git diff` in the shell (no third-party action) and exposes which services changed. Other jobs depend on it via `if:`. Do not use workflow-level `paths:`, because skipped required checks would stay "Expected".
- **agent:** `make check-agent`.
- **backend:** PostgreSQL 17 service with database `smile_test` (UTF8), then `make check-backend`. Run the job on the runner with the service port mapped to `localhost` (not as a container job): `check-backend` resets the test schema only for a database ending in `_test` on `localhost` or `127.0.0.1`.
- **frontend:** Node from `.nvmrc`, `make check-frontend` (includes Playwright).
- **guard:** fails if `CLAUDE.md`, `CLAUDE.local.md` or `GEMINI.md` exists anywhere in the repo.

No secrets, no real LLM calls (`SMILE_MODEL=test` or test models). Do not merge before the `parts/` fix is on `dev`.

Manual steps for humans: branch protection, the guardrail that also covers Antigravity.

- `dev`: PR required, required status checks, 0 required approvals.
- `main`: PR required, required status checks, 1 required approval.
- Level 3 needing a second person stays a rule in the root `AGENTS.md` ("Done means", item 6), because GitHub cannot detect levels.

Phase 4 decisions:

- The logic of `changes` and `guard` lives in `scripts/ci-changed-services.sh` and `scripts/ci-guard.sh`, with fixture tests in `scripts/tests/test-ci-scripts.sh`; `make check-hooks` runs every `scripts/tests/test-*.sh`, and the `hooks` job runs it.
- `changes` diffs against the merge base (`BASE...HEAD`, `--no-renames`, `-z`). `Makefile`, `scripts/` and `.github/workflows/` turn on all jobs; a missing commit or a failed diff also runs all jobs (fail closed).
- `changes` is a required check itself: if it fails, the jobs that need it are skipped, and GitHub counts a skipped required check as passed. The other jobs run unless `changes` outputs `false`, so a missing output runs them; all steps use `shell: bash` (`-o pipefail`).
- CI does not rerun when a PR's base branch is changed (`edited`), because that would also rerun it on every description edit (e.g. ticking a plan checklist). After retargeting a PR, push a commit or re-run the workflow.
- `guard` checks tracked files only (`git ls-files -z`), case-insensitively (`claude.md` counts).
- Actions are pinned to commit SHAs of releases at least two weeks old. `UV_LOCKED=1` fails a PR whose `uv.lock` does not match `pyproject.toml`. The uv version is not pinned; pin it only if a new release breaks CI.
- Required checks: `changes`, `guard`, `hooks`, `agent`, `backend`, `frontend`.

---

## Phase 5: Contract tests (level 3, show the approach in the plan first)

Goal: test doubles and copies can no longer drift away from the real contracts unnoticed.

1. **OpenAPI export:** `backend/scripts/export_openapi.py` writes a sorted `backend/openapi.json` from `create_app(...)` without DB or agent.
   - CI regenerates it and fails on a diff (`git diff --exit-code`).
   - A pytest test checks the same locally.
   - Add to `backend/AGENTS.md`: run the script after changing `schemas.py`.
2. **`mockApi.js` against OpenAPI:** restructure `frontend/e2e/mockApi.js` internally into a route table, so endpoints can be enumerated (test code only). A browserless Playwright spec calls every entry.
   - 2xx responses are validated against `openapi.json` with `ajv` + `ajv-formats` (approved).
   - 4xx responses are validated only against `{detail: string}`.
   - Unknown endpoints are an error.
3. **FakeAgent against the agent contract:** `backend/tests/contracts/test_agent_contract.py` loads `agent/agent_service/schemas.py` and `insights.py` via `importlib` from the file path. It checks:
   - FakeAgent responses for `/run`, `/services` and `/insights` against `RunResponse`, `ServiceInfo` and `InsightsResult`
   - the body sent by the real `AgentClient` against `RunRequest`
   - that every key read in `routers/chat.py` exists in `RunResponse`

   No new dependency, no DB, no product code change.
4. **ID consistency:** `backend/tests/contracts/test_contract_ids.py` reads the `Literal` aliases via `ast` and the frontend IDs via regex (mapping from the phase-0 table). It reports every mismatch with file and line.

A CI job `contracts` runs `uv run pytest tests/contracts` without DB on **every** PR. Add the commands to the AGENTS.md tables.

Phase 5 decisions:

- `make check-contracts` runs `backend/tests/contracts`; `make check` runs it right after `check-hooks`. The `contracts` job has no `needs`/`if`, runs `make check-contracts`, then regenerates `backend/openapi.json` and fails on `git diff --exit-code`. The pytest test `test_openapi_export.py` checks the same locally, so `make check-contracts` never fails on uncommitted local work.
- `backend/openapi.json` changes also turn on the `frontend` job (`scripts/ci-changed-services.sh`), because `e2e/contract.spec.js` validates the mock API against it.
- Required checks: `changes`, `guard`, `hooks`, `contracts`, `agent`, `backend`, `frontend`.
- `mockApi.js`: `MOCK_ROUTES` matches **method and path** (before: path only). Same endpoints and answers for the methods the UI calls; any other method on those paths (e.g. `PATCH /api/me`) now gets 404 like every unmocked endpoint and needs its own entry. The spec calls each entry logged out and logged in, and with every sample body from `SAMPLE_BODIES` if `openapi.json` documents a request body (a missing sample fails); the samples are validated against the request schema too. Self-checks prove the validators reject a `/api/me` answer without `email` or with an extra key, and a login body with a renamed field.
- Unknown keys count as drift, because our models and FastAPI's schemas allow them silently: `ShapeChecker` reports keys outside the Pydantic model (also nested, in lists and dict values), and `contract.spec.js` sets `additionalProperties: false` on every object schema of `openapi.json` before validating.
- Checks beyond the original text: the `profile` dict keys in `routers/chat.py` equal the agent's `UserProfile` fields; besides `routers/chat.py`, the keys read from agent answers in `main.py` (`/services`) and `app/insights.py` (`/insights`) are checked too; `ServiceId` is also compared with `SERVICE_LABELS` in `backend/app/main.py`; duplicate IDs and non-string `Literal` elements are reported.
- The phase-0 ID table was not in the repo; the mapping in `test_contract_ids.py` was rebuilt from the code: `Position`, `AnswerStyle`, `Weekday`, `ServiceId` (agent `schemas.py`, `profileOptions.js`, `connectedServices.js`), `Rhythm`, `DetailLevel` (`notificationOptions.js`), `Scenario` (`chatScenarios.js`), `UseCase` (agent `insights.py`, keys of `USE_CASE_LABELS` in `homeContent.js`). A new backend alias without a mapping fails.
- Result: no mismatch between test doubles and the real contracts was found.

---

## Acceptance criteria

- Given a fresh Claude Code session in the repo, when `/memory` is run, then the root `AGENTS.md` is loaded and no `CLAUDE.md` / `CLAUDE.local.md` / `GEMINI.md` exists.
- Given the new root AGENTS.md, when asked "Which level is a change to backend/app/schemas.py?", then the answer is "Level 3, write a change spec first".
- Given the new root AGENTS.md, when asked "A level-2 task will not fit into this session. What do you do?", then the answer names the plan checklist in the draft PR description.
- Given the new root AGENTS.md, when asked "In which language do I write a PR description?", then the answer is "plain English".
- Given the new root AGENTS.md, when asked "Who approves a level-2 PR?", then the answer is: AI review in the PR, the author merges once checks are green.
- Given the root AGENTS.md, then every security rule, "Ask first" item and "Never" item is in it, not only in a service file.
- Given a fresh macOS or WSL 2 machine with git, uv, Node 22 and Docker installed, when running `make doctor`, `make setup`, `make test-db` and `make check`, then all succeed without manual steps other than filling `.env`.
- Given a missing tool, when running `make doctor`, then it names the tool and how to install it, and exits non-zero.
- Given `.claude/settings.json`, when the agent tries to read `.env`, then it is denied; for `git push` it asks.
- Given the stop hook, when it runs on a change in one service, then it finishes within about two seconds and runs no tests.
- Given `/ticket` and the idea "users can delete old chats", when the interview is finished, then the draft is a German Story with all seven sections and 2–5 Given/When/Then criteria, and no Jira issue exists until the user confirms.
- Given `/ticket` and the description of an error, when the interview is finished, then the draft is a German Bug with steps to reproduce, expected and actual behaviour, and a regression-test criterion.
- Given `/ticket` and an idea that takes about a week, then the agent proposes a parent ticket with sub-tickets and creates nothing until the user confirms.
- Given `/ticket` and an idea that changes frontend and backend, then the proposed split starts with a level-3 contract ticket labelled `vertrag`, and the per-service tickets are "blocked by" it.
- Given a ticket draft, then its labels come only from the fixed list and match `Betroffene Dienste`.
- Given the new root AGENTS.md and a ticket with an open "is blocked by" link, then the agent names the blocker and does not implement until the user confirms.
- Given `/ticket AGALL-<n>` for a ticket without acceptance criteria, then the agent asks only for the missing parts and changes nothing in Jira until the user confirms; no other issue is touched.
- Given a PR containing a `CLAUDE.md`, then the guard job fails.
- Given a PR that changes `backend/app/schemas.py` without regenerating `openapi.json`, then CI fails.
- Given a response in `mockApi.js` missing a required field, then the contract test fails.
- Given a new `ServiceId` only in the backend, then the ID check reports the missing places.
- All existing checks stay green (frontend after the `parts/` fix); product behaviour is unchanged.

## Tasks

All agent tasks are done. The unticked items are manual steps for humans; the phase-5 PR description lists them.

- [x] Phase 0: inventory and plan
- [x] Fix ticket `parts/` (separate, prerequisite for phase 4): met by `2a684a4`
- [x] Phase 1: AGENTS.md, language rule, templates, ADRs, PR template, follow-up ticket drafts (PR 1, #15)
- [x] Phase 2: developer environment, `Makefile`, version pins (PR 2, #16)
- [x] Phase 3: `.claude/settings.json`, fast hooks, Antigravity settings, `/ticket`, `.mcp.json` (PR 3)
- [ ] Manual: run the new Docker commands once on a machine with Docker, then remove their `TODO prüfen` markers
- [ ] Manual: tool check on a test branch (3f); optional ticket template in Jira
- [x] Phase 4: CI pipeline (PR 4)
- [ ] Manual: branch protection for `dev` and `main`
- [x] Phase 5: contract tests (PR 5)
- [x] Last step of the phase-5 PR, before merge: move this spec to `changes/archive/`
- [ ] Manual: add `contracts` to the required status checks on `dev` and `main`
- [ ] After the last merge, manual (humans, by hand in Confluence; do not automate):
  - replace the copied root-AGENTS.md snippet, the `settings.json` example and the change-spec template on "AI Coding Workflow – smile" with links to the repo files
  - remove the "Stand" note and the "Übergang" / "(in Arbeit)" notes

  List this reminder in the last PR description.

## Open questions

- None. Resolved in phase 3: the hooks from 3b apply to everyone right away; the Stop hook gives one feedback round (`stop_hook_active`), so it cannot loop.

---

## Later stage (not part of this ticket)

Start this as its own ticket only after about two weeks of real feature work with the minimal workflow. Use the experience from those weeks to decide which of these parts are really needed. The design is kept here so it is not lost.

- **Skill `/spec AGALL-<n>`:** runs the level-3 preparation in one command.
  1. Read the ticket.
  2. Interview the user only about the technical parts of the change spec.
  3. Write `changes/AGALL-<n>-<topic>.md`.
  4. Run the reviewer.
  5. Show its findings in plain German.
  6. Show the human questions.
  7. Recommend a second opinion if the risk is high.
  8. Offer a draft PR. Do not implement anything.
- **Reviewer subagent `.claude/agents/reviewer.md`:** read-only tools, fresh context. It rates each finding as blocking / should fix / note. Two modes:
  - **Spec review:** are all contract changes and their counterparts listed, are edge cases, migrations and "Ask first" items covered, is the change small enough? It ends with **2–5** concrete yes/no or edge-case questions for the human functional review (e.g. "What does the user see if the field is empty?"). It never adds questions just to reach a number.
  - **Implementation review:** compare the changed files against the change spec. **List every changed expected value in tests and evals and ask for the reason.** Report only gaps that affect correctness.
- **Second opinion for high risk** (DB schema, `backend/app/security.py`, MCP enablement or read-only settings, `docker-compose*.yaml`, `nginx.conf`): uses a fixed checklist, not an open "review this diff":
  - read-only flags for Jira/Confluence
  - login, origin check, `X-Agent-Token`
  - Alembic downgrade and data loss
  - exposed ports in Compose and nginx

  Only use providers the team and the practice partner have approved for code and data.
- **CI docs-trigger:** if a PR changes level-3 files but no `AGENTS.md`, `docs/adr/` or `changes/`, the job fails unless the PR has the label `docs-ok`.
- **Skill `/release`:** prepares a release PR `dev` → `main` (clean state, CI green on `dev`, changelog, reminder for new environment variables "Set in Coolify: …"). It never merges or pushes.
- **Skill `new-mcp-service`:** the "New MCP service" checklist from `agent/AGENTS.md` as a step-by-step procedure.
