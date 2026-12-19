# SMILE

**S**elf-learning **M**ulti-agent **I**ntelligence for **L**earning and **E**nablement

smile is a personal AI learning companion: it helps people learn to work with AI. Users are invited, sign in, chat
with an AI agent and get learning impulses that fit their role. smile can read public sources and, if an admin allows
it, a person's work data (Jira, Confluence, Outlook, calendar), always read-only. The app runs on Docker Compose.

```
Browser ─► web (nginx + React) ─/api─► backend (FastAPI) ─X-Agent-Token─► agent (Pydantic AI)
                                          │      │                          ├─► mcp-jira, mcp-confluence (read-only)
                                          │      └─► Microsoft Graph        └─► DeepSeek, public MCP sources
                                          ▼          (mail, calendar)
                                   db (PostgreSQL 17)
```

## What smile does

- **Chat** with an AI agent (DeepSeek via Pydantic AI). Every answer says why, which method it used and which model
  it recommends. Conversations are stored per person.
- **Home page** with learning impulses, AI news and model comparisons (Artificial Analysis).
- **Weekly update** in the bell, on the day the person chose.
- **New mails and appointments**: after connecting a personal Microsoft account, smile shows a short summary and an
  AI tip for each new mail or appointment, on the home page and in the bell (ADR 0006).
- **Accounts**: registration only by invitation link; password reset and change; delete your own account.
- **Admins** invite people and grant work data sources per person.

## Data sources

| Kind      | Sources                                                                                  | Who can use them                          |
| --------- | ---------------------------------------------------------------------------------------- | ----------------------------------------- |
| Public    | Artificial Analysis, Microsoft Learn, Microsoft Roadmap & Azure Updates, OpenAI Docs, Claude Docs | Everyone; each person switches them on |
| Work data | Jira, Confluence, Outlook, calendar                                                      | Off by default; only admins grant them per person (ADR 0003) |

smile never writes to these systems: no mails sent, no appointments or tickets created or changed.

## Quick start

Requirements: macOS or Linux (on Windows: WSL 2), `git`, `make`, `uv`, Node.js 22, Docker.

```bash
make doctor    # check tools, Docker and .env; names the fix for anything missing
make setup     # install dependencies; creates .env from .env.template
               # then fill in .env: POSTGRES_PASSWORD, AGENT_TOKEN (and DEEPSEEK_API_KEY for real AI answers)
make doctor    # run again until everything is OK
make up        # start everything -> http://localhost:8080
make down      # stop; your data stays
```

`make help` lists all commands, including the checks (`make check`).

Locally, every mail smile sends (invitations, password reset) is caught by Mailpit instead of being delivered.

**First admin:** registration needs an invitation, so create the first admin in the backend container:

```bash
docker compose exec backend python -m scripts.admin make-admin <email>
```

## Optional features

Each feature stays off while its variables in `.env` are empty.

| Feature                      | Variables in `.env`                                              | Notes |
| ---------------------------- | ---------------------------------------------------------------- | ----- |
| Jira, Confluence             | `JIRA_*`, `CONFLUENCE_*`                                         | Read-only MCP servers |
| Artificial Analysis          | `AA_API_KEY`, `AA_MCP_URL`                                       | Model data for home page and chat |
| Mail and appointment hints   | `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TOKEN_KEY`, `BRIEFING_INTERVAL_MINUTES` | Entra app registration for personal Microsoft accounts, redirect URI `<PUBLIC_URL>/api/microsoft/callback`; how to create `MS_TOKEN_KEY` is in `.env.template` |
| Real mail delivery           | `SMTP_*`, `MAIL_FROM`                                            | Production uses Brevo (ADR 0004) |
| Invitations                  | `INVITE_DOMAINS`                                                 | Mail domains admins may invite |

## Deployment

Coolify deploys `main` automatically from `docker-compose.yaml`. Only `web` is reachable from outside; secrets are set
in Coolify and available at runtime only. Work happens on branches off `dev`; a release is a PR `dev` → `main`
(details in [`AGENTS.md`](AGENTS.md)).

## Where to read on

| Topic                                          | File                                             |
| ---------------------------------------------- | ------------------------------------------------ |
| Rules, workflow, commands, security boundaries | [`AGENTS.md`](AGENTS.md)                         |
| Naming, JSON and commit conventions            | [`CONTRIBUTING.md`](CONTRIBUTING.md)             |
| Agent service: endpoints, contract, model      | [`agent/README.md`](agent/README.md)             |
| Backend: API, database, structure              | [`backend/README.md`](backend/README.md)         |
| Frontend: structure, Figma mapping, assets     | [`frontend/README.md`](frontend/README.md)       |
| Product boundary for work data                 | [`docs/adr/0003-product-boundary.md`](docs/adr/0003-product-boundary.md) |
| Mail and calendar via Microsoft Graph          | [`docs/adr/0006-microsoft-graph-polling.md`](docs/adr/0006-microsoft-graph-polling.md) |
| Change specs and architecture decisions        | [`changes/`](changes/), [`docs/adr/`](docs/adr/) |