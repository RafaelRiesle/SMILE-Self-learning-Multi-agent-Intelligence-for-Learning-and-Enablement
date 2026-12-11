# AGALL-132: Single default model deepseek:deepseek-chat

Ref: AGALL-132 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal
Every place that defines a fallback model uses `deepseek:deepseek-chat`, the cheaper DeepSeek model.

## Affected services and files
- `docker-compose.yaml` (agent, `SMILE_MODEL` fallback: `deepseek:deepseek-v4-pro` → `deepseek:deepseek-chat`)
- `agent/tests/test_settings.py` (new: guards that the compose fallback matches the `Settings.model` default)
- Already correct, unchanged: `agent/agent_service/settings.py` (`model = 'deepseek:deepseek-chat'`),
  `.env.template`, `agent/.env.example`

## Contract changes (before → after)
- backend/app/schemas.py: none
- agent/agent_service/schemas.py: none
- Counterparts to update: none

## Migration and risk
- No DB migration.
- `docker-compose.yaml` is under "Ask first"; only the fallback value changes, no ports, networks or services.
- Rollout: a value set for `SMILE_MODEL` in Coolify overrides the fallback. After the redeploy the user checks
  `SMILE_MODEL` in Coolify, sets it to `deepseek:deepseek-chat` or clears it, then restarts `agent`.
  The PR names this as a step after the deploy.

## Technical checks
- `test_compose_model_fallback_matches_settings_default`: reads `SMILE_MODEL: ${SMILE_MODEL:-…}` from
  `docker-compose.yaml` and compares it with `Settings.model_fields['model'].default`; fails before the change.
- `make check-agent`, `make check-contracts`.

## Tasks
- [ ] Write `agent/tests/test_settings.py` and watch it fail
- [ ] Change the fallback in `docker-compose.yaml`
- [ ] `make check-agent` and `make check-contracts` pass
- [ ] Move this spec to `changes/archive/`, commit
- [ ] Review (code-reviewer) and merge via `/finish`

## Open questions
- none
