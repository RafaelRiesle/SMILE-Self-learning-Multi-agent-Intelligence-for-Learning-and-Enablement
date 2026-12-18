# AGALL-133: OpenAI and Claude docs as public data sources

Ref: AGALL-133 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal

smile can answer questions about the OpenAI and Claude platforms from their official documentation by connecting
the two hosted docs MCP servers through the service catalog (ADR 0005).

## Affected services and files

- agent: `agent_service/catalog.py` (two `ServiceSpec`s), `agent_service/settings.py` (fields `mcp_openai_docs`,
  `mcp_claude_docs`), `agent_service/schemas.py` (`SERVICE_IDS`), `.env.example`, `tests/test_catalog.py`,
  `tests/test_run.py`
- backend: `app/schemas.py` (`SERVICE_IDS`); no other code
- frontend: `e2e/mockApi.js` (`SERVICES`); no app code
- operations (Ask first): `docker-compose.yaml` (agent variables `SMILE_MCP_OPENAI_DOCS`, `SMILE_MCP_CLAUDE_DOCS`
  with public default URLs), `.env.template` (`OPENAI_DOCS_MCP_URL`, `CLAUDE_DOCS_MCP_URL`, empty)
- docs: `docs/adr/0003-product-boundary.md` (list both ids under "Public")

## Contract changes (before → after)

- backend/app/schemas.py: `SERVICE_IDS` gains `'openai_docs'`, `'claude_docs'`. `WORK_DATA_SERVICES` unchanged.
- agent/agent_service/schemas.py: `SERVICE_IDS` gains the same two ids.
- Counterparts to update: `SERVICE_CATALOG` (agent), `SERVICES` in `frontend/e2e/mockApi.js`.
  `openapi.json` is unchanged (`ServiceId` is a checked string, ADR 0005).

## Catalog entries

```python
(
    ServiceSpec(
        id="openai_docs",
        name="OpenAI Docs",
        llm_label="OpenAI Docs (offizielle OpenAI-Doku und API-Referenz, nur lesen)",
        category="public",
        url_setting="mcp_openai_docs",
    ),
)
(
    ServiceSpec(
        id="claude_docs",
        name="Claude Docs",
        llm_label="Claude Docs (offizielle Claude-Doku und API-Referenz, nur lesen)",
        category="public",
        url_setting="mcp_claude_docs",
    ),
)
```

- Category 2 "Public read" (ADR 0003): public vendor documentation, no work data, no admin grant.
- No API key (`auth=None`). Kept defaults: `namespaced=False` (prefixes `openai_docs_`, `claude_docs_`),
  `server_instructions=False`, `read_only_service=False`, no allowlist unless the OpenAI probe needs one.
- Placed after `microsoft_roadmap` in the catalog, so the public sources stay together.

## Migration and risk

- No DB migration. Both sources are off until a person switches them on.
- **Read-only (Ask first: enabling MCP tools).**
  - Claude Docs, probed 2026-12-11 (`tools/list`): `search_docs`, `get_navigation`, `get_doc`, `get_api_endpoint`,
    all `readOnlyHint: true`. The existing filter lets them through; no allowlist.
  - OpenAI Docs: not probed yet (this cloud session's network blocks `developers.openai.com`). Probe with
    `uv run python -m agent_service.check_mcp openai_docs`. If tools lack `readOnlyHint`, pause and decide an
    allowlist with the user (as in AGALL-130); if the server needs a key, pause: that changes the ticket.
- Context size: docs pages can be long; watch it in the manual test.
- Trust: answers carry third-party docs text (prompt injection surface), same class as Microsoft Learn;
  `server_instructions=False` keeps server text out of the instructions.
- Network: the agent already has the `egress` network. No new container, port or published service.
- Rollout: Coolify needs no new variable (public URLs as Compose defaults).

## Technical checks

- agent `tests/test_catalog.py::test_openai_docs_is_public_with_safe_defaults`,
  `test_claude_docs_is_public_with_safe_defaults` (fail before the catalog entries exist).
- agent `tests/test_run.py`: `test_services` and `test_services_have_category` gain the two sources (expected
  values changed for a real reason: new sources; named in the PR).
- `make check-agent`, `make check-backend` (no backend code change, but the schema changes), `make check-frontend`
  (mock), `make check-contracts`.
- `check_mcp claude_docs` and `check_mcp openai_docs` (no LLM) results in the PR.
- Manual: profile shows both sources without a grant; switched on, the example questions from the ticket name the
  matching source under "Verbundene Quellen".

## Tasks

- [ ] Tests first: catalog tests and `test_run.py` expectations; watch them fail
- [ ] Contract: both ids in both `SERVICE_IDS`, mock `SERVICES`; ADR 0003 lists them as public
- [ ] Agent: two `ServiceSpec`s, `Settings` fields, `.env.example`
- [ ] Compose and `.env.template` with default URLs
- [ ] `make check-agent`, `check-backend`, `check-frontend`, `check-contracts` pass
- [ ] `check_mcp claude_docs` here; `check_mcp openai_docs` where the host is reachable (user or allowed network)
- [ ] Move this spec to `changes/archive/`, commit
- [ ] Independent review

## Open questions

- Does the OpenAI docs server mark its tools `readOnlyHint` and work without a key? Answered by the probe above.
