# AGALL-120: /work, review and /finish – guided flow from ticket to merge

Ref: AGALL-120 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal
After `/ticket`, two manual skills carry a change to `dev`: `/work` plans and implements, `/finish` checks the review
proof, asks once and then merges and closes the ticket; hints about review and second approval depend on the level.

## Comparison with OpenSpec (read 2026-12-10, Fission-AI/OpenSpec `main` @ `4c2da48`, MIT)

Sources: `skills/openspec-apply-change/SKILL.md`, `skills/openspec-verify-change/SKILL.md`,
`skills/openspec-archive-change/SKILL.md`.

**apply → `/work`**

| OpenSpec apply | Ours |
| --- | --- |
| Select the change, announce "Using change: …" and how to override | Take over: key from `$ARGUMENTS` or the branch name; announce ticket, level and base branch |
| Store selection, project check, `openspec status` / `instructions` CLI, lifecycle actions | Drop. The ticket is the spec; context = ticket parts 1+2, parent goal and order, change spec (level 3), nearest AGENTS.md, other services' `schemas.py` only |
| Show progress "N/M tasks" | Take over for the level-3 spec task list and the level-2 checklist in a draft PR; level 1 has none |
| Task loop: say which task, minimal focused change, tick the box right after, tick only when fully done | Take over |
| Pause if unclear, if a design issue shows, or if work goes beyond the spec; never silently narrow, defer or drop specified behaviour | Take over; plus "level 2 turns into level 3 → stop" |
| Fluid: suggest updating artifacts when reality differs | Level 3: update the change spec (with consent). Levels 1/2: part 2 is a one-off record; name the deviation and put it into the PR |
| On completion "suggest review or verification before archiving" | Take over and extend: at the end `/work` asks to start the review (levels 2/3 required, level 1 optional, never automatic), shows the findings and loops fix → new review until it is clean |
| Completion / pause output blocks | Take over, short, German |

Ours, not in apply: blocker check, predecessors merged in `dev`, branch from `dev` (or the ticket's „Ziel-Branch“),
level, plan approval, tests first, `make check-*`, missing local prerequisites, ground-rule hint.

**verify → `.claude/agents/code-reviewer.md`** (one reviewer, no second agent)

| OpenSpec verify | Ours |
| --- | --- |
| Three dimensions Completeness / Correctness / Coherence, summary table first | Take over, measured against the ticket |
| Task completion + spec coverage (every requirement implemented) | Completeness: every acceptance criterion implemented and covered by at least one test; level-3 spec tasks all ticked |
| Requirement mapping + scenario coverage (`#### Scenario`) | Correctness: the tests really check the criterion (Given/When/Then = scenario) |
| REMOVED / RENAMED requirements: baseline from main spec, check behaviour is really gone / kept | Correctness: behaviour the ticket removes is really gone (existing "Removed behavior" check stays); no main specs, so no baseline lookup |
| Design adherence (`design.md`) | Coherence: code follows „Ansatz und Entscheidungen“ (level 3: the change spec); nothing from „Nicht Teil dieses Tickets“ is built |
| Code pattern consistency | Already covered by the AGENTS.md rules check |
| "Not applicable" vs "Not verified"; never score a skipped check as passing; no readiness claim while a check is skipped | Take over: mandatory section "Not checked"; "Ready to merge" only with a reason if something is not checked |
| CRITICAL / WARNING / SUGGESTION; "when unsure, pick the lower one"; every issue actionable with `file:line` | Keep `important` / `nit` / `pre_existing`; take over "when unsure, lower" and actionability |
| Old artifacts missing → mark checks not verified | Tickets without part 2: check against goal and scope as far as possible, list the rest under "Not checked" |
| `allowed-tools: Bash(openspec:*)` | Drop; tools stay read-only |

**archive → `/finish`**

| OpenSpec archive | Ours |
| --- | --- |
| Select and announce the change | Take over (ticket from branch) |
| Incomplete artifacts / tasks: warn and ask, do not block on warnings | Take over: open spec tasks or plan items appear in the one summary before the one confirmation |
| Delta → main spec sync | Drop (no main specs). Nearest analogue, "Done means" 2, shows as a warning if `AGENTS.md` is untouched but rules or contracts changed |
| Move the change folder to `archive/` (with collision check) | Move happens in `/work` as the last task before the review (otherwise the move would change the reviewed commit); `/finish` only checks it |
| Summary output | Take over |

Ours, not in archive: review proof, commit, push, PR, CI, merge with branch deletion, Jira „Fertig“,
level hints, "Wer hat geprüft?", ground-rule hint.

## Affected services and files
- `.claude/skills/work/SKILL.md` (new) and `.claude/skills/work/LICENSE` (MIT text + Fission AI copyright, like `/explore`)
- `.claude/skills/finish/SKILL.md` (new)
- `.claude/agents/code-reviewer.md` (verify dimensions, `model: inherit`, result with commit and model, licence header)
- `.claude/settings.json` (push and Jira status prompts)
- `.github/pull_request_template.md`
- `AGENTS.md` (root): "Workflow", "Done means" 6, "Tools", "Github"; stays at or below 213 lines
- No service code, so no `agent/`, `backend/` or `frontend/` checks.

## Design decisions
- **Both skills manual only:** `disable-model-invocation: true`, like `/ticket` and `/explore`. German, informal „du“.
- **Level** is decided in `/work` and recomputed by `/finish` the same way: the highest of the ticket's „Stufe“,
  a change spec in `changes/` or `changes/archive/` (→ 3), and the diff touching a level-3 file (→ 3).
- **No `/review` skill** (answers the open question). The review is the last step of `/work`, started on request;
  a third command adds nothing.
- **Order (changed 2026-12-10):** implement → checks → commit → AI review at the end of `/work`, findings fixed there
  with a new review → only when it is clean: `/finish`, which then asks the second person to check (level 3). The
  first draft put the review offer into `/finish`; then findings showed up only after the work counted as done.
- **Where the review proof lives:** in the PR section "AI review result". The reviewer stays read-only (independence,
  AGALL-118). The author's session writes the reviewer's block into the PR body unchanged (`gh pr edit --body-file`).
  If no PR exists yet, `/work` pushes and opens it as a **draft** right before the review. Reviews by another provider's tool are
  pasted by hand, with commit and model.
- **Proof check in `/finish` (levels 2/3), the safety net:** the section names a commit; it must equal local `HEAD`.
  Empty, different, or uncommitted changes → stop and offer a new review (same steps as in `/work`). Not automatic.
  Important findings in the result → back to `/work`. The model is shown, never checked.
- **Change spec archive:** `/work` moves the spec to `changes/archive/` in its last commit, so the reviewer sees the
  final state and `/finish` does not create a new commit after the review.
- **`/finish` order:** proof (2/3) → summary with level hint, ground-rule hint, open tasks → **one confirmation** →
  `make check-*` for changed areas + `check-contracts` → commit (Conventional Commits) → push → create or update the
  PR from the template, mark ready → level 3: ask „Wer hat geprüft?“ (name, or „niemand, weil …“), write it into the
  PR → wait for CI; on failure stop, show the failing job and its log excerpt, do not merge →
  `gh pr merge --merge --delete-branch` → verify the remote branch is gone → Jira „Fertig“. Base is `dev`, or the
  ticket's „Ziel-Branch“.
- **Level hints before the confirmation:** level 1 none; level 2 recommend looking at diff and review; level 3 explicit
  request that the second person checks the PR now. Never blocks.
- **Ground-rule hint:** if the diff (in `/work`: the plan) touches any `AGENTS.md` or `.claude/`: a marked block saying
  the coding flow for team and AI tools may change, old vs. new in plain words, request to discuss in the team and
  have the second person check it; the same text goes into the new PR section. Never blocks.
- **Reviewer result header:** `Input: git diff <base>...HEAD at <sha>`, plus `Model: <model id>` (from its own system
  prompt; "unknown" if it cannot tell). `model: inherit` pins the reviewer to the calling session's model even if a
  default sub-agent model is configured; a different Claude model is chosen at call time.
- **Licence:** header comments in `work/SKILL.md` and `code-reviewer.md` name source, commit and "adapted, MIT";
  full text in `.claude/skills/work/LICENSE` (the agent file points there). `/finish` copies no OpenSpec text.
- **Settings:** add `mcp__atlassian__transitionJiraIssue` to "allow" and remove `mcp__atlassian__transition*Jira*`
  from "ask" ("ask" beats "allow"). `Bash(git push *)` moves from "ask" to "allow" (open question 1). Creating and
  editing tickets keeps asking.
  Note: these rules only match the server name `atlassian` from `.mcp.json`; a claude.ai connector has another name.
- **AGENTS.md:** `/work` and `/finish` named in "Tools" (with the line for other tools); "Done means" 6: review required for levels
  2/3, optional for level 1, proof = commit + model in the PR; level 3 and ground rules: request, not a required
  approval; „Ticket size“ shortened by one line. Result: still 213 lines. No `GEMINI.md`.
- **PR template:** review optional for level 1; "Reviewed commit" and "Model" fields; new section „Ändert Grundregeln
  (AGENTS.md / .claude/)?“; level 3 field "Checked by". Headings stay English (repo language rule).

## Contract changes (before → after)
- None. No schemas, models or `openapi.json` change.

## Migration and risk
- No migration. Old PRs keep their review section; the new fields apply to new PRs only.
- `/finish` merges with one confirmation: the summary must show level, hints and the base branch above the question.
- Draft PR at the end of `/work` (only when a review is started): it is visible on GitHub early; it merges nothing.
- `feature/**` has no ruleset today (checked 2026-12-10: "Basis" covers `dev`, `main`; "main:review-Pflicht" adds one
  approval on `main`), but AGENTS.md "Github" claims it does. See open question 1.

## Technical checks
- `make check-hooks`, `make check-contracts`, `bash scripts/ci-guard.sh`; `wc -l AGENTS.md` ≤ 213.
- No automated tests for skills. The PR lists one short trial run per acceptance criterion (what was done, what
  happened), in a fresh session. Trial runs that would merge or change Jira use a throwaway branch / are described
  as a dry run up to the confirmation.

## Tasks
- [x] Write `.claude/skills/work/SKILL.md` and `LICENSE`.
- [x] Write `.claude/skills/finish/SKILL.md`.
- [x] Extend `.claude/agents/code-reviewer.md`.
- [x] Update `.claude/settings.json`.
- [x] Update `.github/pull_request_template.md`.
- [x] Update `AGENTS.md` without making it longer ("Github" already names `feature/**`; true once the ruleset is extended).
- [x] Trial runs per acceptance criterion: skipped by decision of the ticket owner (2026-12-10); the first real
      `/work` and `/finish` runs serve as the trial.
- [x] PR note: „Confluence aktualisieren: Workflow-Seite (Ablauf /work → Review → /finish)“.
- [ ] Ruleset "Basis" extended to `feature/**`: the ticket owner adds it after the merge (decided 2026-12-10);
      until then a push to `feature/*` does not prompt.
- [x] Move this spec to `changes/archive/`.
- [ ] Independent review; second person checks (level 3).

## Open questions
- None. Decided on 2026-12-10:
  1. **Push without a prompt:** `refs/heads/feature/**` is added to the ruleset "Basis" (PR and CI required, no
     deletion, no force push; a repo admin does it on GitHub), then `git push` moves from "ask" to "allow". The ruleset
     is added by the ticket owner after the merge (changed 2026-12-10). (A narrower "ask" for `feature/*` only is not reliable:
     `git push origin HEAD:feature/x` would slip through.)
  2. **Draft PR when the review starts:** accepted. The review itself moved to the end of `/work` (decided later the
     same day, see "Order").
