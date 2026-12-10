# 0005: Service catalog – one list of data sources, checked ids instead of a Literal

- Date: 2026-12-10
- Status: Accepted

## Context

Every data source (MCP server today; APIs and a document search later) is listed in about 15 places across agent,
backend and frontend: two `ServiceId` literals, `WorkDataServiceId`, three label dicts, settings fields,
`connectedServices.js`, `openapi.json` and the mocks. Adding one source is therefore always a level-3 change to the
contract, and the lists can drift apart. smile will get more sources, so this cost grows with every one (AGALL-124).

## Decision

- **One catalog in the agent** describes every data source: id, label, kind (`mcp`, `api`, `rag`), category
  (`public`, `work_data`) and how to reach it. Settings, toolsets and the read-only filter are built from it
  (AGALL-126). URLs and credentials still come only from environment variables, never from a request or the DB.
- **The agent publishes the catalog** through its existing `GET /services`. The backend takes labels and categories
  from there (AGALL-127), the frontend from `GET /api/services` (AGALL-128). No other service keeps its own list.
- **Only `category` crosses the contract** besides `id`, `label` and `available`. Kind, LLM label and connection
  details stay inside the agent.
- **`ServiceId` is a checked string, not a `Literal`:** it must match `^[a-z][a-z0-9_]{1,31}$` and be a known id.
  An unknown id is rejected with 422, as before. `ServiceId` and `WorkDataServiceId` are the exceptions to the rule
  that ids are `Literal` aliases (root `AGENTS.md`).
- **The category is the ADR 0003 classification.** A source with `category = 'work_data'` is off by default and
  needs an admin's grant per person; the PR that adds a catalog entry is where its category is reviewed. This
  replaces "classifies it here" in ADR 0003 for new sources.

## Alternatives considered

- Keep `ServiceId` as a `Literal`: every new source would stay a contract change in three services.
- Store sources in the database and manage them in the admin UI: URLs would no longer come only from the
  configuration, and an admin account could point the agent at any host in the internal network.
- A shared YAML file copied into every image: weaker type checks, and backend and frontend would still need a new
  build for every source.
- Only a script or skill that edits all 15 places: it automates the duplication instead of removing it.

## Consequences

- A new source is a catalog entry, a container and environment variables; the contract stays as it is.
- `ty` no longer catches a mistyped service id; the runtime check and the contract tests do.
- The backend depends on the agent for labels and categories; if the agent is unreachable, an unknown source
  counts as work data (safe default, AGALL-127).
- Follow-up: the `/add-service` skill and a checklist in `agent/AGENTS.md` (AGALL-129).

---

- [X] Does this decision change the architecture overview (C4) in Confluence? No; the containers and their
  connections stay the same, only the data inside `GET /services` grows.
