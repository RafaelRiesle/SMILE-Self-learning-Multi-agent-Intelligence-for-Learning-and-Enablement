# AGALL-118: AI code review always by an independent reviewer sub-agent

Ref: AGALL-118 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal
The AI review of every PR runs in a separate reviewer sub-agent with fresh context, never inline in the author's chat.

## Affected services and files
- `AGENTS.md` ("Done means", point 6; still 213 lines)
- `.claude/agents/code-reviewer.md` (new, read-only tools)
- `.github/pull_request_template.md` ("AI review result")

## Contract changes (before → after)
- None. No schemas, models or `openapi.json` change.

## Migration and risk
- No migration. Risk: other tools (T3 Code, Antigravity) do not load `.claude/agents/`; they run the file's prompt
  in a new session instead, as point 6 says.

## Technical checks
- `make check-hooks`, `make check-contracts`.

## Tasks
- [x] Update `AGENTS.md`, point 6.
- [x] Add `.claude/agents/code-reviewer.md`.
- [x] Update the PR template.
- [x] Run the review with the new sub-agent and paste its result into the PR.

## Open questions
- None.
