# AGALL-126: Agent builds its services from the service catalog

Ref: AGALL-126 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal

Describe every data source once in `agent_service/catalog.py` and derive toolsets, prefixes, headers, read-only
filter, names and LLM labels from it, so a new MCP service is one catalog entry plus its settings field.

## Affected services and files

- agent: new `agent_service/catalog.py`, new `agent_service/providers.py`; changed `mcp_registry.py`, `settings.py`,
  `instructions.py`, `main.py`, `check_mcp.py`; new `tests/test_catalog.py`, `tests/test_providers.py`;
  `agent/AGENTS.md` ("New MCP service")
- backend (tests only): `tests/contracts/readers.py`, `tests/contracts/test_readers.py`,
  `tests/contracts/test_contract_ids.py`
- docs: ADR 0005 status Proposed → Accepted (AGALL-125 is merged)

## Contract changes (before → after)

- `agent/agent_service/schemas.py`: none. `SERVICE_IDS`, `ServiceId`, `ServiceInfo` stay as AGALL-125 left them.
- `GET /services`: same body. `label` and `category` now come from the catalog.
- `backend/app/schemas.py`, `openapi.json`, `frontend/`: none.
- Contract test: agent `SERVICE_NAMES` and `SERVICE_CATEGORIES` stop being dict literals (they are built from the
  catalog), so `DictKeyReader` can no longer read them. A new `CatalogReader` reads the `ServiceSpec(...)` calls in
  `catalog.py` via `ast` (ids, and ids per category). It replaces the two `mcp_registry.py` readers and also covers
  `SERVICE_LABELS` (`instructions.py`); that closes AGALL-125 review finding 3 without a separate fix.

## Design

- `ServiceSpec` (frozen dataclass, one per data source): `id: ServiceId`, `name` (UI label, German),
  `llm_label` (German text for the instructions, fixed), `category: ServiceCategory`, `url_setting` (name of the
  `Settings` field holding the URL), `auth: AuthSettings | None` (names of the key, header and prefix fields),
  `namespaced: bool` (tools already carry the service name, no prefix), `server_instructions: bool`,
  `read_only_service: bool`, `read_only_allowlist: frozenset[str]`, `kind: Literal['mcp']`.
- `SERVICE_CATALOG: tuple[ServiceSpec, ...]` with the five existing services and exactly today's values
  (`artificial_analysis`: namespaced, server instructions, read-only service; others: prefixed, filtered).
- `ServiceProvider` (ABC in `providers.py`): `build(spec, target, *, read_only, headers) -> AbstractToolset`;
  `build_registry` skips a service whose URL is not set. `McpProvider` holds today's `build_toolset` logic and the
  read-only filter. `PROVIDERS: dict[kind, ServiceProvider]`;
  `ApiProvider` and `RagProvider` are not part of this ticket.
- `Settings` keeps one explicit field per service (`mcp_jira` …), so env names (`SMILE_MCP_JIRA` …) and Coolify
  stay unchanged and `ty` still checks the types. `mcp_targets()` and `mcp_headers()` keep their signatures but loop
  over the catalog. A test asserts that every `url_setting` and `auth` field name exists on `Settings`.
- `mcp_registry.py`: `build_registry` loops over the catalog via `PROVIDERS`; `SERVICE_NAMES`, `SERVICE_CATEGORIES`,
  `NAMESPACED_SERVICES`, `SERVER_INSTRUCTIONS_SERVICES`, `READ_ONLY_SERVICES`, `READ_ONLY_ALLOWLIST` are derived from
  the catalog (kept as names so `check_mcp.py`, `main.py` and the tests read them as before). `McpRegistry` is unchanged.
- `instructions.SERVICE_LABELS` is built from `ServiceSpec.llm_label`. The texts stay fixed strings in the agent's
  code; nothing from the request reaches the instructions.

## Migration and risk

- No DB migration, no Compose change, no new env variable, no dependency.
- Security ("Ask first"): `READ_ONLY_SERVICES` and `READ_ONLY_ALLOWLIST` move into the catalog with the **same**
  values (only `artificial_analysis` is a read-only service; allowlist empty). The filter logic of `_is_read_only`
  moves unchanged into `providers.is_read_only`; `SMILE_MCP_READ_ONLY` stays as it is. Risk: a wrong flag in a
  catalog entry would let write tools through → covered by the existing test
  `test_profile_becomes_instructions_and_only_enabled_read_only_tools` (unchanged), the provider tests and a catalog
  test that only `public` sources may have `read_only_service=True`.
- Work data stays off by default: the agent still only builds toolsets for ids the backend sends (`toolsets_for`).

## Technical checks

- Unchanged and green: all tests in `agent/tests/` (`test_run.py`, `test_insights.py`, `test_schemas.py`, `agents/`).
- `tests/test_catalog.py`: `test_catalog_ids_match_service_ids`, `test_catalog_ids_are_unique`,
  `test_catalog_settings_fields_exist`, `test_only_public_sources_skip_read_only_filter`,
  `test_service_names_and_labels_come_from_catalog`, `test_catalog_flags_match_registry`.
- `tests/test_providers.py`: `test_every_catalog_kind_has_a_provider`,
  `test_mcp_provider_prefixes_unless_namespaced`, `test_mcp_provider_hides_tool_without_read_only_hint`,
  `test_mcp_provider_allowlist_lets_listed_tool_through`, `test_mcp_provider_read_only_service_keeps_all_tools`,
  `test_build_registry_skips_service_without_url`.
- Backend contract tests: `test_catalog_reader_*` in `test_readers.py`; `test_contract_ids.py` green; mutation check:
  a catalog entry with an unknown id or a wrong category fails with file and line.

## Tasks

- [X] 1. ADR 0005 status Accepted; AGALL-125 review nits 2 (ADR wording) and 4 (`profile.spec.js` category)
- [X] 2. Tests for the catalog (`tests/test_catalog.py`), watch them fail
- [X] 3. `catalog.py` with `ServiceSpec` and `SERVICE_CATALOG`
- [X] 4. Tests for the provider (`tests/test_providers.py`), watch them fail
- [ ] 5. `providers.py` with `ServiceProvider` and `McpProvider`; `mcp_registry.py` and `settings.py` use the catalog
- [ ] 6. `instructions.py`, `main.py`, `check_mcp.py` read from the catalog
- [ ] 7. Contract test: `CatalogReader` with tests; `test_contract_ids.py` uses it
- [ ] 8. `agent/AGENTS.md` "New MCP service" shortened to the new steps
- [ ] 9. All checks green (`make check`); move this spec to `changes/archive/`
- [ ] 10. Review (`code-reviewer`) and second person

## Open questions

- None. Decided: `Settings` keeps one explicit field per service (typed, nothing changes in Coolify); generating the
  fields from the catalog (`create_model`) was rejected because `ty` would no longer see them.
