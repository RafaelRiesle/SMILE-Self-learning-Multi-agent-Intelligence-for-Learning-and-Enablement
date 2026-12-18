# AGALL-130: Microsoft Roadmap and Azure Updates as a public data source

Ref: AGALL-130 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal

smile can answer questions about planned Microsoft 365 / Copilot features and Azure updates and retirements by
connecting the hosted Microsoft Release Communications (MRC) MCP server through the service catalog (ADR 0005).

## Affected services and files

- agent: `agent_service/catalog.py` (one `ServiceSpec` with a `read_only_allowlist`), `agent_service/settings.py`
  (field `mcp_microsoft_roadmap`), `agent_service/schemas.py` (`SERVICE_IDS`), `.env.example`,
  `tests/test_catalog.py`, `tests/test_run.py`
- backend: `app/schemas.py` (`SERVICE_IDS`); no other code, no test change (backend tests use their own fake catalog)
- frontend: `e2e/mockApi.js` (`SERVICES`); no app code
- operations (Ask first): `docker-compose.yaml` (agent variable `SMILE_MCP_MICROSOFT_ROADMAP`), `.env.template`
- docs: `docs/adr/0003-product-boundary.md` (classify the new id)

## Contract changes (before → after)

- backend/app/schemas.py: `SERVICE_IDS` gains `'microsoft_roadmap'`. `WORK_DATA_SERVICES` unchanged (public source).
- agent/agent_service/schemas.py: `SERVICE_IDS` gains `'microsoft_roadmap'`.
- Counterparts to update: `SERVICE_CATALOG` (agent), `SERVICES` in `frontend/e2e/mockApi.js`.
  `openapi.json` is unchanged (`ServiceId` is a checked string, ADR 0005).

## Catalog entry

```python
ServiceSpec(
    id="microsoft_roadmap",
    name="Microsoft Roadmap & Azure Updates",
    llm_label="Microsoft Roadmap & Azure Updates (geplante Microsoft-365-Funktionen, Azure-Neuerungen, nur lesen)",
    category="public",
    url_setting="mcp_microsoft_roadmap",
    read_only_allowlist=frozenset(
        {
            "get_recent_m365_roadmaps",
            "get_m365_roadmap_by_id",
            "get_recent_azure_updates",
            "get_azure_update_by_id",
        }
    ),
)
```

- Category 2 "Public read" (ADR 0003): public Microsoft release information, no work data, no admin grant.
- No API key (`auth=None`), no licence (Microsoft API terms of use apply).
- Kept defaults: `namespaced=False` (prefix `microsoft_roadmap_`), `server_instructions=False`,
  `read_only_service=False`.

## Migration and risk

- No DB migration. The source is off until a person switches it on.
- **Read-only (Ask first: enabling MCP tools).** Probe on 2026-12-11 (`tools/list`): the server offers exactly four
  tools and marks **none** with `readOnlyHint`, so the filter would drop all of them. Their names differ from the
  Microsoft docs page (`get_recent_m365_roadmaps`, `get_m365_roadmap_by_id`, `get_recent_azure_updates`,
  `get_azure_update_by_id`). All four take only `id` or `filter`/`search`/`skip`/`include_facets` and return public
  release posts. Chosen: an explicit allowlist of these four names, not `read_only_service=True`, so a tool
  Microsoft adds later stays blocked until someone reviews it.
- Context size: one list call returned about 43 KB (up to 50 posts with truncated descriptions). Acceptable for the
  model's context; watch it in the manual test.
- Network: the agent already has the `egress` network. No new container, port or published service.
- Trust: answers can contain text from Microsoft posts (prompt injection surface), same class as Artificial Analysis;
  `server_instructions=False` keeps server text out of the instructions.
- Rollout: Coolify needs no new secret (public URL with a default in Compose).

## Technical checks

- agent `tests/test_catalog.py::test_microsoft_roadmap_is_public_and_allowlists_only_its_four_read_tools`.
- agent `tests/test_run.py`: `test_services` and `test_services_have_category` gain the new source (expected values
  changed for a real reason, named in the PR).
- `make check-contracts`: the new id is in every id list.
- `uv run python -m agent_service.check_mcp microsoft_roadmap` (no LLM): four tools, all ✓ (verified 2026-12-11).
- Manual: profile shows the source without a grant; switched on, "Welche Azure-Dienste werden dieses Jahr
  abgekündigt?" names Azure Updates posts and "Verbundene Quellen: Microsoft Roadmap & Azure Updates".

## Tasks

- [X] Contract: `'microsoft_roadmap'` in both `SERVICE_IDS`, mock `SERVICES`; ADR 0003 lists it as public
- [X] Agent: `ServiceSpec` with allowlist, `Settings.mcp_microsoft_roadmap`, `.env.example`, tests
- [X] Compose/`.env.template`: `SMILE_MCP_MICROSOFT_ROADMAP: ${MS_ROADMAP_MCP_URL:-https://www.microsoft.com/releasecommunications/mcp}`
- [X] `check_mcp microsoft_roadmap` result in the PR
- [ ] Independent review
- [X] Move this spec to `changes/archive/`

## Open questions

- none (read-only handling is the allowlist above, to be approved with this spec)
