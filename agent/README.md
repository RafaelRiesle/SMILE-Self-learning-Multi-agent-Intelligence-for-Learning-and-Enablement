# SMILE – Agent service (Pydantic AI + MCP)

Internal service: only the backend calls it, protected by `X-Agent-Token`. It is stateless. The backend sends the
history with every call, and the service returns the new messages.

| Endpoint        | Purpose                                                          |
| --------------- | ---------------------------------------------------------------- |
| `POST /run`     | `RunRequest` → `RunResponse`, see `agent_service/schemas.py`     |
| `GET /services` | every service, what smile reads there, whether it is reachable and its ADR 0003 category |
| `POST /briefings` | `BriefingRequest` → `BriefingResponse`: summary and AI recommendation per new mail or appointment (ADR 0006): one model call without tools, results in request order |
| `GET /health`   | health check (no token)                                          |

The contract lives in `agent_service/schemas.py`; its counterpart in the backend is `backend/app/agent_client.py`.

## Run locally (in `agent/`)

Commands and checks: `AGENTS.md` in this folder.

```bash
cp .env.example .env     # set DEEPSEEK_API_KEY
uv sync
uv run uvicorn agent_service.main:app --reload --port 8001
uv run pytest            # no API key needed: fake model + in-process MCP server
```

## What happens where

- **`agents/`:** one class per agent that extends `BaseAgent` and provides `ask()` (`SmileAgent`, `InsightsAgent`,
  `FeaturesAgent`, `BriefingAgent`). Dynamic instructions from the profile are rebuilt on every run.
- **`/insights`:** two runs side by side. `InsightsAgent` reads Artificial Analysis (models, news; required).
  `FeaturesAgent` reads Microsoft Learn (new Microsoft 365 features; optional, `features` stays empty if it is not
  set up or fails). `insights.py` `sanitize()` keeps only links to each source's own hosts.
- **`instructions.py`:** texts per position, AI experience, answer style and service. The profile arrives as IDs
  only, so no free text ends up in the instructions.
- **`catalog.py`:** the service catalog, one `ServiceSpec` per data source (ADR 0005).
- **`providers.py`:** turns a catalog entry into a toolset; `McpProvider` adds the prefix (`jira_…`) and the
  read-only filter (`readOnlyHint`).
- **`mcp_registry.py`:** one toolset per catalog service whose URL is set. Per run the agent gets only the enabled
  services.
- **`errors.py`:** user-facing error messages in German (API key, credit, connection …).
- **Model:** switch via `SMILE_MODEL` in the Pydantic AI format `<provider>:<model>`; the default is in
  `agent_service/settings.py`. `SMILE_MODEL=test` uses Pydantic AI's test model, which returns placeholders without a
  key and calls every tool once. Useful for checking the MCP connection.
