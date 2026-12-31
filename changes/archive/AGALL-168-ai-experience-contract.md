# AGALL-168: AI experience in the profile (contract)

Ref: AGALL-168 (goal, scope and acceptance criteria live in Jira; do not copy them here). Parent: AGALL-1.
Unblocks AGALL-169 (agent instructions) and AGALL-170 (frontend).

## Goal
Store an optional AI experience level per person and send it as an ID with every agent request, so agent and
frontend can build on it in parallel.

## Affected services and files
- backend: `app/schemas.py`, `app/models.py`, new migration `alembic/versions/0008_ai_experience.py`,
  `app/routers/me.py`, `app/routers/chat.py`, `app/agent_client.py`, `app/briefings.py`, `openapi.json`
- agent: `agent_service/schemas.py` (alias and `UserProfile` field only; no instructions, that is AGALL-169)
- frontend (stub only): `src/data/profileOptions.js`, `e2e/mockApi.js`, `src/services/smileApi.js` (JSDoc)
- tests: `backend/tests/routers/test_me.py`, `backend/tests/test_chat.py`, `backend/tests/test_briefings.py`,
  `backend/tests/test_migrations.py`, `backend/tests/contracts/test_contract_ids.py`, `agent/tests/test_schemas.py`

## Contract changes (before → after)
- `backend/app/schemas.py`: new `AiExperience = Literal['beginner', 'intermediate', 'advanced']`;
  `MeResponse.ai_experience: AiExperience | None = None` (`aiExperience` in JSON); same field in `MeUpdate`.
- `agent/agent_service/schemas.py`: same alias; `UserProfile.ai_experience: AiExperience | None = None`.
- `backend/app/agent_client.py`: `AgentProfile.ai_experience`.
- Counterparts to update: `openapi.json` (export script), `AI_EXPERIENCES` in `profileOptions.js` with the labels
  from AGALL-1, `aiExperience: null` in the `ME` mock, JSDoc of `getMe`/`updateMe`.
- Unchanged: no new endpoint; the agent ignores the field until AGALL-169.

## Decision: clearing the value
Today `PATCH /api/me` ignores `null` for `position`, `answer_style` and `update_day`, so they cannot be reset.
AGALL-1 asks that the experience can be reset, so for `aiExperience` only an explicit `null` clears it
(`'ai_experience' in body.model_fields_set`); a missing field keeps the value. The other fields stay as they are
(not part of this ticket).

## Migration and risk
- `0008`: `ALTER TABLE users ADD COLUMN ai_experience VARCHAR(32) NULL`. Existing accounts get `NULL`, which means
  "no answer" and changes nothing in the chat. Downgrade drops the column; only the new answers are lost.
- Security: the value is a `Literal` on both sides; unknown values get 422 at the backend and a validation error at
  the agent. It always comes from the DB, never from the chat request (`chat.py`, `briefings.py`).
- Rollout: migrate runs before backend. An older agent ignores the extra field (`UserProfile` drops unknown keys),
  so nothing breaks, but the value only arrives once both are deployed; ship backend and agent in the same Compose
  release.
- Changed expected values: `test_briefings.py` and `test_chat.py` assert the exact profile dict sent to the agent;
  both gain `'ai_experience': None`. Listed in the PR.

## Technical checks
- `test_me_update_ai_experience_stored_and_returned`: PATCH each ID, GET returns it.
- `test_me_update_ai_experience_null_clears_it` and `test_me_update_without_ai_experience_keeps_it`.
- `test_me_update_unknown_ai_experience_returns_422_and_saves_nothing`: 422, nothing stored.
- `test_chat_sends_ai_experience_from_db`: the profile sent to the agent carries the DB value.
- Agent: `UserProfile` accepts the three IDs and `None`, rejects others.
- Contract tests: `IdMapping('AiExperience', …)` over agent alias, backend alias and `AI_EXPERIENCES`;
  `openapi.json` up to date.
- Migration: `test_upgrade_to_0008_keeps_accounts_without_ai_experience`, `test_downgrade_from_0008_removes_ai_experience`.

## Tasks
- [x] Tests first (backend, agent, contract mapping) and watch them fail
- [x] Alias and fields in both `schemas.py` and `agent_client.py`
- [x] Column in `models.py` and migration `0008` (upgrade and downgrade)
- [x] `me.py` (response, update with explicit null), `chat.py`, `briefings.py`
- [x] Export `openapi.json`
- [x] Frontend stub: `AI_EXPERIENCES`, `ME` mock, JSDoc
- [x] `make check-backend`, `make check-agent`, `make check-frontend`, `make check-contracts`
- [x] Update `backend/AGENTS.md` / `agent/README.md` if they list profile fields (they do not; nothing to change)
- [x] Move this spec to `changes/archive/`
- [ ] Review (code-reviewer) and second person before merge

## Open questions
- none
