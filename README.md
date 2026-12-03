# SMILE

**S**elf-learning **M**ulti-agent **I**ntelligence for **L**earning and **E**nablement

smile is a personal AI learning companion. Users sign in, chat with an AI agent and connect read-only data sources
(Jira, Confluence, Artificial Analysis). The app runs on Docker Compose.

```
Browser ─► web (nginx + React) ─/api─► backend (FastAPI) ─► agent (Pydantic AI) ─► DeepSeek, MCP data sources
                                          │
                                          ▼
                                   db (PostgreSQL)
```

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

## Where to read on

| Topic                                          | File                                         |
| ---------------------------------------------- | -------------------------------------------- |
| Rules, workflow, commands, security boundaries | [`AGENTS.md`](AGENTS.md)                     |
| Naming, JSON and commit conventions            | [`CONTRIBUTING.md`](CONTRIBUTING.md)         |
| Agent service: endpoints, contract, model      | [`agent/README.md`](agent/README.md)         |
| Backend: API, database, structure              | [`backend/README.md`](backend/README.md)     |
| Frontend: structure, Figma mapping, assets     | [`frontend/README.md`](frontend/README.md)   |
| Change specs and architecture decisions        | [`changes/`](changes/), [`docs/adr/`](docs/adr/) |
