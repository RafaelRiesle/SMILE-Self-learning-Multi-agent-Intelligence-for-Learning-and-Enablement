# AGALL-150: Service catalog names what smile reads per source

Ref: AGALL-150 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal
Every data source in `GET /api/services` carries a German one-line `reads` text, defined once in the agent's catalog.

## Affected services and files
- agent: `agent_service/catalog.py` (`ServiceSpec.reads`, one text per entry), `agent_service/schemas.py`
  (`ServiceInfo.reads`), `agent_service/main.py` (`GET /services` passes it), `tests/test_catalog.py`,
  `tests/test_schemas.py`, `tests/test_main.py` (or wherever `/services` is tested).
- backend: `app/catalog.py` (`CatalogEntry.reads`), `app/schemas.py` (`ServiceInfo.reads`), `app/main.py`
  (`/api/services` passes it), `openapi.json` (regenerated), `tests/conftest.py` (FakeAgent answers with `reads`),
  `tests/test_main.py`.
- frontend: `e2e/mockApi.js` (`SERVICES` entries get `reads`); no `src/` change (AGALL-151 shows it).

## Contract changes (before → after)
- agent/agent_service/schemas.py: `ServiceInfo {id, label, available, category}` →
  `{id, label, reads, available, category}`, `reads: str = Field(min_length=1, max_length=120)`.
- backend/app/schemas.py: `ServiceInfo {id, label, available, granted, category}` → adds
  `reads: str` (same bounds), described as "What smile reads from this source, one German line".
- backend/app/catalog.py: `CatalogEntry` adds `reads: str` (the contract test keeps its fields equal to the
  agent's `ServiceInfo`).
- Counterparts to update: `backend/openapi.json`, FakeAgent in `backend/tests/conftest.py`, `SERVICES` in
  `frontend/e2e/mockApi.js`.

## Texts (from Figma `src/settings/state.tsx`; display names stay as they are)
| id | reads |
| --- | --- |
| outlook | Betreff und Inhalt freigegebener Nachrichten |
| calendar | Titel, Zeit und Beschreibung freigegebener Termine |
| confluence | Seiten in freigegebenen Bereichen |
| jira | Tickets aus deinen Projekten |
| artificial_analysis | Öffentliche Modellbewertungen |
| microsoft_learn | Öffentliche Dokumentation |
| microsoft_roadmap | Öffentliche Ankündigungen |
| openai_docs | Öffentliche Dokumentation |
| claude_docs | Öffentliche Dokumentation |

## Migration and risk
- No DB change. No security impact: fixed texts from the catalog, no user data.
- Rollout: agent and backend deploy together from one compose file. A backend that meets an agent without
  `reads` skips every catalog entry as malformed and caches the empty list for the catalog TTL (300 s), so
  `/api/services` can show no data sources for up to five minutes after a deploy in the wrong order (corrected after
  the review of `dev`).
- The frontend ignores the new field until AGALL-151.

## Technical checks
- agent `test_every_catalog_entry_names_what_it_reads` (non-empty, at most 120 characters, no source without it).
- agent `/services` test: the answer carries each entry's `reads`.
- agent `test_schemas`: `ServiceInfo` without `reads` is rejected.
- backend `test_main`: `GET /api/services` passes `reads` through.
- contracts: `test_catalog_entry_fields_match_service_info`, `test_fake_agent_services_match_service_info`,
  openapi up to date; frontend `e2e/contract.spec.js` validates the mock against `openapi.json`.

## Tasks
- [x] Agent tests first (catalog, schema, `/services`), watch them fail.
- [x] Agent: `ServiceSpec.reads`, texts, `ServiceInfo.reads`, `/services`.
- [x] Backend tests first (`/api/services`, FakeAgent), watch them fail.
- [x] Backend: `CatalogEntry.reads`, `ServiceInfo.reads`, `/api/services`; regenerate `openapi.json`.
- [x] Frontend mock: `reads` on every `SERVICES` entry.
- [x] Checks: `make check-agent`, `make check-backend`, `make check-frontend`, `make check-contracts`.
  (`check-frontend` here ran with a local Playwright config pointing at the container's Chromium.)
- [x] Update `agent/README.md` (`/services` contract), `agent/AGENTS.md` and `backend/AGENTS.md`.
- [ ] Review and merge (via `/finish`).

## Open questions
- none
