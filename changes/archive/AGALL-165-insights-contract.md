# AGALL-165: Insights contract for Microsoft 365 features and try-it prompts

Ref: AGALL-165 (goal, scope and acceptance criteria live in Jira; do not copy them here). Epic: AGALL-163.

## Goal
`GET /api/insights` can carry up to 3 new Microsoft 365 features and an optional try-it prompt per AI insight, so the
agent ticket (AGALL-166) and the frontend ticket (AGALL-167) can start in parallel.

## Affected services and files
- agent: `agent/agent_service/insights.py` (the `/insights` response model `InsightsResult` lives here, not in
  `schemas.py`; the ticket's hint names `schemas.py`, the code wins), `agent/tests/test_insights.py`
- backend: `backend/app/schemas.py`, `backend/app/insights.py` (stores the snapshot), `backend/app/routers/insights.py`,
  `backend/openapi.json`, `backend/tests/conftest.py` (FakeAgent), `backend/tests/test_insights.py`
- frontend: `frontend/e2e/mockApi.js` (stub), `frontend/e2e/contract.spec.js`, `frontend/src/services/smileApi.js`
  (JSDoc of `getInsights` only)

## Contract changes (before → after)
- agent `insights.py`:
  - new `FeatureProduct = Literal['teams', 'outlook', 'word', 'excel', 'powerpoint', 'copilot']`
  - new `FeatureItem(product, title, benefit, try_prompt, url: str | None)`, with German field descriptions like
    the existing models
  - `NewsItem`: + `try_prompt: str | None = None` (a question to try it in the chat, German, "du", at most 200 chars)
  - `InsightsResult`: + `features: list[FeatureItem] = Field(default_factory=list, max_length=3)`
  - new `InsightsDraft(models, news)`: the model's output type (`InsightsAgent`). It has no `features`, so the model
    is not asked for them; `InsightsResult` extends it. Added after review: a required feature field in the model's
    output could make the daily run retry or fail.
  - `sanitize(draft: InsightsDraft) -> InsightsResult`:
    - returns `features=[]` for now. There is no Microsoft source yet, so anything the model put there would be made
      up. AGALL-166 adds the source and its link check (`learn.microsoft.com`).
    - drops a `try_prompt` that is empty or longer than 200 characters.
- backend `schemas.py`:
  - new `FeatureProduct` alias (same literal)
  - new `InsightsFeature(product, title, benefit, try_prompt: str = Field(max_length=200), url: str | None)`
  - `InsightsNews`: + `try_prompt: str | None = Field(default=None, max_length=200)`
  - `InsightsResponse`: + `features: list[InsightsFeature] = Field(default_factory=list, max_length=3)`
    (`maxItems: 3` in `openapi.json`, AC 1)
- backend `insights.py`: the snapshot stores `features` next to `models` and `news`.
- backend `routers/insights.py`: returns `features=snapshot.data.get('features', [])[:3]`. An older snapshot without
  the key gives `[]`; a stored snapshot with more than 3 cannot break the answer.
- Counterparts to update:
  - `openapi.json`, regenerated with `uv run python -m scripts.export_openapi`
  - FakeAgent in `backend/tests/conftest.py`: answers with one feature and one news `try_prompt`
  - `e2e/mockApi.js`:
    - the default answer keeps `features: []`, so Home still shows its sample data
    - new exported `LIVE_INSIGHTS_SAMPLE` (status `ok`, one model, one news item with `tryPrompt`, two features),
      for AGALL-167's tests; `contract.spec.js` validates it against `openapi.json`

## Migration and risk
- No DB migration. `insights_snapshots.data` is JSONB, and old rows simply have no `features` key.
- Order: none. `features` is optional on every side, so agent, backend and frontend can deploy in any order. An old
  agent answers without `features`, and the backend stores `[]`.
- Risk: the model invents Microsoft features before there is a source. This is covered by leaving `features` out
  of the model's output schema, so `/insights` always returns `features=[]`, and by a test.
- Security: no new endpoint, no new data, only public content. Links are still checked by host in the agent.

## Technical checks
- Agent:
  - `test_model_is_not_asked_for_features_until_a_source_exists`
  - `test_sanitize_keeps_short_try_prompt_and_drops_long_one`
- Backend:
  - `test_refresh_stores_and_returns_features`
  - `test_old_snapshot_without_features_returns_empty_list`
  - `test_stored_snapshot_with_more_than_three_features_returns_three`, `test_openapi_documents_at_most_three_features`,
    agent `test_insights_result_allows_at_most_three_features` (added after review: AC 1 limit)
  - `test_every_backend_alias_has_a_mapping`: the new `FeatureProduct` alias is mapped to the agent's literal; its
    frontend labels follow in AGALL-167
  - contracts: `test_fake_agent_insights_match_insights_result`, `test_backend_reads_only_agent_contract_keys` (now
    also reads `features`), `test_openapi_export`
- Frontend: `e2e/contract.spec.js` validates the default `/api/insights` answer and `LIVE_INSIGHTS_SAMPLE`.

## Tasks
- [x] Tests first: agent sanitize tests, backend store/return tests, FakeAgent with `features` (watch them fail)
- [x] Agent: `FeatureProduct`, `FeatureItem`, `NewsItem.try_prompt`, `InsightsResult.features`, `sanitize()`
- [x] Backend: schemas, snapshot storage, router; regenerate `openapi.json`
- [x] Frontend: `mockApi.js` default `features: []`, `LIVE_INSIGHTS_SAMPLE`, contract check, JSDoc in `smileApi.js`
- [x] Checks: `make check-agent`, `make check-backend`, `make check-frontend`, `make check-contracts`
- [x] Update `backend/AGENTS.md` or `agent/README.md` only if they describe the insights fields (they do not)
- [x] Move this spec to `changes/archive/` before the review
- [ ] Review (code-reviewer), then merge after the second person checked (level 3)

## Open questions
- none
