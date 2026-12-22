# AGALL-166: Microsoft 365 features and benefit-led AI news in the insights overview

Ref: AGALL-166 (goal, scope and acceptance criteria live in Jira; do not copy them here). Epic: AGALL-163.
Builds on AGALL-165 (insights contract). It was started on `AGALL-165-insights-contract` before AGALL-165 was merged,
as the user decided; AGALL-165 is now merged into `dev` (PR #98), and this branch is based on `dev`.

## Goal
The daily `/insights` run fills `features` with 1–3 new Microsoft 365 features from Microsoft Learn. It also words the
AI news by what you can now do better, each with a try-it question.

## Affected services and files
- agent:
  - `agent/agent_service/insights.py`
  - new `agent/agent_service/agents/features.py`
  - `agent/agent_service/instructions.py`
  - `agent/agent_service/main.py`
  - `agent/agent_service/check_insights.py`
  - tests: `agent/tests/test_insights.py`, new `agent/tests/agents/test_features.py`
- mcp:
  - no change. `microsoft_learn` is already in `catalog.py`, and `docker-compose.yaml` already sets
    `SMILE_MCP_MICROSOFT_LEARN` with the public default `https://learn.microsoft.com/api/mcp`.
- backend, frontend: no change. AGALL-165 already stores and passes `features` through.

## Code vs. ticket (the code wins)
- **Service catalog:** the ticket expects a new read-only service in `catalog.py`. It is already there, so there is no
  new service and no catalog change.
- **No "Ask first" needed for tools:** probed on 2026-12-22, all three Microsoft Learn tools (`microsoft_docs_search`,
  `microsoft_docs_fetch`, `microsoft_code_sample_search`) carry `readOnlyHint=True`. They already pass the read-only
  filter, so `ENABLED_TOOLS`, `read_only_service` and `read_only_allowlist` stay unchanged.
- **Release notes page:** fetching the whole page "Microsoft 365 Copilot release notes" fails, because the server's
  answer is over 1 MB. `microsoft_docs_search` returns the dated chunks of that page ("What changed / Why"), so the
  instructions use search.
- **Microsoft Roadmap:** `microsoft_roadmap` is also in the catalog, but it is not used here. Its links do not point
  to `learn.microsoft.com`, which AC 1 requires.
- **`try_prompt` on features:** the ticket hint says `sanitize` "shortens" `try_prompt`. A cut-off question reads
  badly, so a feature whose question is blank or longer than 200 characters is dropped instead. News keep today's
  rule: the question is dropped and the news item stays.

## Decisions
- **Products (user, 2026-12-22):** all six (`teams`, `outlook`, `word`, `excel`, `powerpoint`, `copilot`), but only
  new features with an AI connection.
- **Two model runs, side by side (the features run is an `asyncio` task next to the Artificial Analysis run):**
  - the existing `InsightsAgent` with Artificial Analysis gives models and news
  - a new `FeaturesAgent` with Microsoft Learn gives features
  - why separate runs: if Microsoft Learn is not configured, or its run fails or times out, that run is logged and
    `features=[]`, while models and news still come (AC 3). With one shared run, a Learn error would break the whole
    overview.
  - the features run is cancelled when the request ends in any way, also when it is cancelled (added after review).
  - the features run has its own time limit (`FeaturesAgent(timeout=120 s)`, well below the backend's 300 s), after
    which the overview comes without features. Added after review.
  - cost: one more model call per day.

## Contract changes (before → after)
- No API contract change. `/insights` still answers with `InsightsResult`, as defined in AGALL-165.
- Agent-internal changes in `insights.py`:
  - new `FeaturesDraft(features: list[FeatureItem])`, the `FeaturesAgent`'s output type
  - `FeatureItem.url` description names Microsoft Learn
  - `ALLOWED_LINK_HOSTS` is split per source:
    - `AA_LINK_HOSTS`: today's hosts
    - `LEARN_LINK_HOSTS = {'learn.microsoft.com'}`
  - `sanitize(draft, features: FeaturesDraft | None = None) -> InsightsResult`. For features it:
    - keeps at most 3
    - accepts only https links to `learn.microsoft.com` (others become `None`)
    - drops features with a blank or too long question
- `instructions.py`:
  - `INSIGHTS_INSTRUCTIONS`: news titles say what you can now do better (no ranking), plus a `try_prompt` in German,
    "du" form, at most 200 characters (AC 2)
  - new `FEATURES_INSTRUCTIONS`: fixed text, covering:
    - search Microsoft Learn (Microsoft 365 Copilot release notes / what's new) for the newest features
    - only the six products, only features with an AI connection
    - 1–3 entries, newest first
    - benefit and question in German, "du" form
    - links only from the tool results
    - nothing made up; if there is nothing, an empty list
- `main.py` `/insights`:
  - still needs Artificial Analysis (otherwise 409, as today)
  - Microsoft Learn is optional: no toolset → `features=[]`
- `check_insights.py`: also runs the features part, so the paid check shows them. Run only after a yes.

## Migration and risk
- No migration, no new setting and no new variable: the URL setting exists, and Coolify needs nothing new.
- Rollout order: none left. AGALL-165 is already in `dev`.
- Risks:
  - The model invents features. Mitigated by the instructions (only tool data), the host check on links, and the
    limit of 3.
  - Microsoft Learn is slow or down. Mitigated because the features run is separate and its errors are caught.
  - Tool results from Microsoft Learn are untrusted text. The model gets no write tools, and the output is a fixed
    schema.
- Cost: one extra model call per day.

## Technical checks
- Agent unit tests, no network, with fake toolsets and `FunctionModel`:
  - `test_insights_returns_features_from_microsoft_learn`
  - `test_insights_without_microsoft_learn_returns_models_and_no_features` (AC 3)
  - `test_insights_keeps_models_when_features_run_fails` (AC 3)
  - `test_insights_keeps_models_when_features_run_is_too_slow` (AC 3, added after review)
  - `test_news_schema_asks_for_benefit_titles_and_a_question` (AC 2, added after review: the `NewsItem` field
    descriptions the model sees match the instructions)
  - `test_sanitize_keeps_only_learn_links_for_features` (AC 4)
  - `test_sanitize_limits_features_to_three_and_drops_invalid_questions` (AC 1)
  - `tests/agents/test_features.py`: the agent sees only the Microsoft Learn tools
  - instructions test: `FEATURES_INSTRUCTIONS` names the six products and the AI connection
- Contracts: `make check-contracts` (agent `InsightsResult` is unchanged).
- Optional, paid: `python -m agent_service.check_insights`, only after your yes ("Ask first").

## Tasks
- [x] Tests first (see above), watch them fail
- [x] `insights.py`: `FeaturesDraft`, link hosts per source, `sanitize` with features
- [x] `agents/features.py`: `FeaturesAgent`
- [x] `instructions.py`: `FEATURES_INSTRUCTIONS`, `INSIGHTS_INSTRUCTIONS` for benefit-led news and try-it questions
- [x] `main.py`: run both side by side, Microsoft Learn optional; `check_insights.py`
- [x] `agent/README.md`: insights section names Microsoft Learn as the second source
- [x] Checks: `make check-agent`, `make check-contracts`
- [x] Move this spec to `changes/archive/` before the review
- [ ] Review (code-reviewer), then merge after the second person checked (level 3)

## Open questions
- none (products decided above)
