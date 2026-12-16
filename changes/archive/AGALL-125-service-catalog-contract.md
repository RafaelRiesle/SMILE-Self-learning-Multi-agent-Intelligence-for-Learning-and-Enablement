# AGALL-125: Contract for the service catalog

Ref: AGALL-125 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal

Fix the service contract between agent, backend and frontend once, so that a new data source no longer changes it.

## Affected services and files

- Contract: `agent/agent_service/schemas.py`, `backend/app/schemas.py`, `backend/openapi.json`
- Agent (minimal, to keep the contract true): `agent/agent_service/mcp_registry.py`, `agent/agent_service/main.py`
- Backend (minimal, to keep the contract true): `backend/app/main.py` (`GET /api/services`)
- Test doubles and contract tests: `backend/tests/conftest.py` (FakeAgent), `backend/tests/contracts/readers.py`,
  `backend/tests/contracts/test_contract_ids.py`, `frontend/e2e/mockApi.js`, `frontend/e2e/contract.spec.js`
- Docs: `docs/adr/0005-service-catalog.md` (new), `agent/README.md` (`GET /services`), root `AGENTS.md`
  (Python rule on `Literal` IDs)

## Contract changes (before → after)

- `backend/app/schemas.py`:
  - `ServiceId`: `Literal['artificial_analysis', …]` → `Annotated[str, pattern ^[a-z][a-z0-9_]{1,31}$, known id]`.
    "Known id" is checked against a new constant `SERVICE_IDS: frozenset[str]` in the same file (the five ids of
    today). AGALL-127 replaces that constant with the catalog from the agent.
  - `WorkDataServiceId`: `Literal['outlook', …]` → `Annotated[str, same pattern, id in WORK_DATA_SERVICES]`.
    `WORK_DATA_SERVICES` stays a `frozenset[str]`, now written out instead of derived from the `Literal`.
  - New `ServiceCategory = Literal['public', 'work_data']`.
  - `ServiceInfo`: new required field `category: ServiceCategory`.
  - The alias names stay, so `models.py`, `admin.py`, `access.py` and `agent_client.py` need no change.
- `agent/agent_service/schemas.py`:
  - `ServiceId` and new `SERVICE_IDS` exactly as in the backend.
  - New `ServiceCategory = Literal['public', 'work_data']`; `ServiceInfo` gets `category: ServiceCategory`.
- `backend/openapi.json` (regenerated): `ServiceInfo.category` (enum `public`, `work_data`); `enabledServices` and
  `grantedServices` lose their `enum` and get a `pattern` instead.
- Counterparts to update:
  - Agent `GET /services`: fills `category` from a new dict `SERVICE_CATEGORIES` next to `SERVICE_NAMES` in
    `mcp_registry.py`. AGALL-126 replaces both with the catalog.
  - Backend `GET /api/services`: fills `category` from `WORK_DATA_SERVICES`. AGALL-127 takes it from the agent.
  - `FakeAgent` (`backend/tests/conftest.py`) and `SERVICES` in `frontend/e2e/mockApi.js`: add `category`.

## Migration and risk

- No DB migration: `user_services.service_id` and `user_service_grants.service_id` are already `String(32)`.
- Security: an unknown id is still rejected with 422 (agent `RunRequest`, backend `MeUpdate`, `AdminUserUpdate`),
  so nothing new can reach `user_services` or the agent. ADR 0003 is unchanged: a work data source still needs a
  grant (`access.py` untouched).
- Type safety: `ty` no longer catches a typo in a service id at check time; the runtime check and the contract tests
  do. Accepted in ADR 0005.
- SQLAlchemy: `Mapped[ServiceId]` with an `Annotated[str, …]` alias must still map to `String(32)`; checked by the
  existing backend tests.
- Rollout: agent and backend deploy together from one `main`; no order needed.

## Technical checks

- Agent: `test_unknown_service_id_rejected` (exists, stays green); new `test_services_have_category`.
- Backend: new `test_enable_unknown_service_returns_422_and_saves_nothing` (PATCH /api/me);
  `test_admin_update_with_public_service_returns_422` (PATCH /api/admin/users/{id}, exists, stays green);
  new `test_services_have_category` (GET /api/services); schema tests in `tests/test_schemas.py`.
- Contracts: `test_fake_agent_services_match_service_info` (exists, now checks `category`);
  `test_ids_match_backend_alias_no_mismatch` for `ServiceId` and `WorkDataServiceId`, now read from
  `SERVICE_IDS` / `WORK_DATA_SERVICES` instead of the `Literal`.
- Frontend: `contract.spec.js` compares `WORK_DATA_IDS` and the mock work data list with the `category` of the
  mock `SERVICES` instead of the removed `enum` (test changed for a real reason: list it in the PR).
- `make check-contracts`, `make check-agent`, `make check-backend`, `make check-frontend` green.

## Tasks

- [X] 1. ADR `docs/adr/0005-service-catalog.md` from `docs/adr/TEMPLATE.md`
- [X] 2. Agent contract: `ServiceId`, `SERVICE_IDS`, `ServiceCategory`, `ServiceInfo.category` (test first)
- [X] 3. Agent counterpart: `SERVICE_CATEGORIES` and `GET /services` with `category`; `agent/README.md`
- [X] 4. Backend contract: `ServiceId`, `WorkDataServiceId`, `SERVICE_IDS`, `ServiceCategory`, `ServiceInfo.category`
  (tests first)
- [X] 5. Backend counterpart: `GET /api/services` with `category`; `FakeAgent` with `category`
- [X] 6. Contract tests: readers for `frozenset` constants; `test_contract_ids.py` reads `SERVICE_IDS`
  and `WORK_DATA_SERVICES`
- [X] 7. Regenerate `backend/openapi.json`
- [X] 8. Frontend: `SERVICES` in `mockApi.js` with `category`; `contract.spec.js` without `enum`
- [X] 9. Root `AGENTS.md`: `ServiceId` is the exception to "IDs use `Literal` aliases"
- [X] 10. All checks green; move this spec to `changes/archive/`
- [X] 11. Review (`code-reviewer`) and second person

## Open questions

- None. Decided with the author: only `category` crosses the contract; `kind` and the LLM label stay inside the
  agent (AGALL-126). The backend gets the catalog from the agent's existing `GET /services` (AGALL-127).
