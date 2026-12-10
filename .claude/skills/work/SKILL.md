---
name: work
description: Start or resume the implementation of a Jira ticket - read it, check blockers, branch, propose a plan (level 3 - change spec), then tests, code, checks, a commit and, on request, the independent review until it is clean.
disable-model-invocation: true
argument-hint: "[AGALL-<n>]"
license: MIT (partly adapted from Fission-AI/OpenSpec, see LICENSE)
---

<!-- Task loop, pause rules and completion output adapted from OpenSpec `skills/openspec-apply-change/SKILL.md`
(Fission-AI/OpenSpec, commit 4c2da48, 2026-12-08). Copyright (c) 2025 Fission AI Inc. MIT licence, full text in
LICENSE next to this file. Changed: the Jira ticket replaces the OpenSpec change and its CLI; smile's levels, plan
approval, tests first, make checks and review hints added. -->

# /work

Implement one Jira ticket. **The ticket is the spec.** This skill plans, writes tests and code, runs the checks and
commits locally, then offers the independent review. It pushes and opens a draft PR only for that review, merges
nothing and never changes Jira; that is `/finish`.

Talk German with informal "du". The user may rarely code: explain technical terms in plain words.
Follow the root `AGENTS.md` and the nearest `AGENTS.md` of every service you touch; this skill does not repeat them.

Input: `$ARGUMENTS`

- A ticket key (`AGALL-` followed by digits): use it.
- Empty: take the key from the current branch name (`AGALL-<n>-<topic>`). If there is none, ask for the key.

Always announce: „Ticket: AGALL-<n> – <Titel> · Stufe <n> · Basis `<branch>`“.

## 1. Read the ticket

Read it with `getJiraIssue` (`view: "evidence"`, so links come along). If the Atlassian MCP server is not connected,
ask the user to paste the ticket text and say how to connect (`/mcp`).

- Read both parts: part 1 (Zusammenfassung, Kategorie, Betroffene Dienste, Stufe, Nicht Teil dieses Tickets, Offene
  Fragen) and part 2 „Details für die Umsetzung“.
- **Old ticket without part 2:** say so in one sentence and derive the plan from goal and scope. Never invent
  acceptance criteria; ask about the ones that change the outcome.
- **Parent or epic:** read only its goal and order of steps, not its other children.
- **Open questions** in part 1 that change the outcome: ask them before the plan, one at a time.

## 2. Check blockers and predecessors

- An "is blocked by" link to a ticket that is not done: **stop**. Name the blocker with its status and continue only
  if the user confirms.
- Predecessors (earlier steps of the parent, done blockers, „Annahmen“ such as „AGALL-<m> ist gemerged“): check they
  are really in the base branch, e.g. `git fetch origin && git log origin/dev --oneline --grep 'AGALL-<m>'` or
  `gh pr list --state merged --search 'AGALL-<m>'`. Missing → say which and ask whether to continue.

## 3. Branch

- Base: the ticket's „Ziel-Branch“ (`feature/<topic>`) if it names one, else `dev`.
- Already on `AGALL-<n>-…`: this is a **resume**. Read the change spec (level 3) or the checklist in the draft PR
  (`gh pr view --json body`) and continue with the first open item.
- Otherwise, with a clean working tree: `git switch <base> && git pull && git switch -c AGALL-<n>-<topic>`
  (`<topic>`: two or three English words, kebab-case). Uncommitted changes on another branch: stop and ask.

## 4. Level

The level is the **highest** of: the ticket's „Stufe“; 3 if a change spec `changes/AGALL-<n>-*.md` exists (also in
`changes/archive/`); 3 if the plan touches a level-3 file (root `AGENTS.md`, „Ticket levels“). If it differs from the
ticket, say why. If a level-2 task turns out to need a level-3 file later: **stop** and say so.

## 5. Local prerequisites

If the plan needs tools, Docker, the test database or variables from `.env.template`, run `make doctor` and, for
backend tests, `make test-db`. Name what is missing and the fix. **Never read, print or change `.env`.**

## 6. Plan (before any code)

- **Level 1:** show the plan in two or three lines, then start.
- **Level 2:** a plan from part 2 (Akzeptanzkriterien, Ansatz und Entscheidungen, Betroffene Stellen im Code),
  checked against the current code: files, tests per acceptance criterion, order. **Wait for approval.** If it
  cannot be finished in this session, put the approved plan as a checklist into a draft PR (root `AGENTS.md`,
  „Ticket size“).
- **Level 3:** write `changes/AGALL-<n>-<topic>.md` from `changes/TEMPLATE.md` and the ticket's „Hinweise für die
  Change Spec“, checked against the current code (the hints expire once the spec exists). Show it. **Wait for
  approval.** Write decisions the user makes into the spec.
- Code from the ticket that differs from the code today (renamed files, changed functions): say so; the plan follows
  the code, not the ticket.
- **Ground-rule hint** when the plan touches any `AGENTS.md` or anything under `.claude/`:

  > ⚠️ **Grundregeln ändern sich.** Dieser Plan ändert `<Dateien>`. Damit kann sich der Coding-Ablauf für das ganze
  > Team und alle KI-Tools ändern.
  > **Bisher:** <ein, zwei Sätze, einfache Worte> **Neu:** <ein, zwei Sätze>
  > Besprecht das im Team, und die zweite Person sollte den PR prüfen.

## 7. Implement (loop until done or paused)

For each step of the plan (level 3: each task of the spec):

- Say which step you are on („Schritt 3/7: …“).
- **Tests first:** write the test that shows the new behaviour or the bug and watch it fail. Then the code until it
  passes. Keep changes minimal and inside the plan.
- Tick the box (`- [ ]` → `- [x]`) right after the step, and only when its behaviour is fully done, not partly or
  deferred.

**Pause and ask** when:

- a step is unclear;
- the work reveals a design problem (level 3: propose a spec change; levels 1/2: name the deviation, it goes into
  the PR);
- a step needs more than the plan says, or you are tempted to drop, narrow or defer specified behaviour to make it
  fit. Name the added scope; never absorb it silently;
- something from „Nicht Teil dieses Tickets“ would be needed;
- an error or blocker comes up. Never guess.

## 8. Checks

Run for every changed area and fix until all pass: `make check-agent`, `make check-backend`, `make check-frontend`
for the services, `make check-hooks` for `scripts/`, always `make check-contracts`; `make check` if `Makefile`,
`scripts/` or `.github/workflows/` changed. Never change expected values in tests or evals just to make them pass.
If a rule, command or contract changed, update the nearest `AGENTS.md` in the same branch.

## 9. Finish the work locally

- **Level 3:** all spec tasks ticked except review and merge, then move the spec:
  `git mv changes/AGALL-<n>-<topic>.md changes/archive/`. It must happen before the review, so the reviewed commit is
  the final one.
- Commit with Conventional Commits (`feat|fix|chore|docs|refactor|test: …`, see `CONTRIBUTING.md`). No push.

## 10. Report

```
## Umsetzung fertig: AGALL-<n>
Stufe <n> · Branch `AGALL-<n>-<topic>` · Commit `<short sha>`
Erledigt: <Schritte, abgehakt>
Checks: <welche, alle grün>
```

## 11. Review (before `/finish`)

The review **never starts on its own**. Ask:

- **Levels 2 and 3:** „Ein unabhängiges Review ist Pflicht. Soll ich den `code-reviewer` jetzt starten?“
- **Level 1:** „Ein Review ist bei Stufe 1 optional. Soll ich den `code-reviewer` trotzdem starten, oder direkt
  weiter mit `/finish`?“

Name the model options with the question:

- Default: same model as this session (`model: inherit`).
- Another Claude model: say so („starte den code-reviewer mit Sonnet“), also in T3 Code.
- Another provider (GPT, Gemini …): run the prompt from `.claude/agents/code-reviewer.md` in a new session of that
  tool and paste its result into the PR section "AI review result", with commit and model.

On a yes:

1. Push the branch: `git push -u origin HEAD`.
2. No PR yet: create a **draft** into the base branch from `.github/pull_request_template.md`, filled as in
   `/finish`, step 5: `gh pr create --draft --base <base> --title '<type>: <summary> (AGALL-<n>)' --body-file <file>`
   (temporary file in the scratchpad or `$TMPDIR`, never in the repo).
3. Start the sub-agent `code-reviewer` with only „AGALL-<n>, Basis `<base>`“, with the chosen model if one was named.
   Never add what the change is meant to do.
4. Write its result block unchanged into the PR section "AI review result" (`gh pr edit <n> --body-file <file>`) and
   fill the line above it from the block's header: `Reviewed commit`, `Model`, `Ran independently: yes`.
5. Show the verdict and explain each finding in plain words.

Then:

- **Important findings:** fix them like steps 7 to 9 (test first, checks, new commit), then ask again whether to
  start a new review; the old one no longer matches the commit. Repeat until no `important` finding is left.
- **Only `nit` or `pre_existing`:** ask which nits to fix. A fix is a new commit, so levels 2/3 need a new review
  afterwards; say so before fixing.
- **Clean:** „Review sauber (Commit `<short sha>`). Weiter mit `/finish`.“ Level 3 adds: „Dort bitte ich dann die
  zweite Person, den PR zu prüfen.“
- **No review on levels 2/3:** say that `/finish` will ask for it again.

On pause instead of completion:

```
## Umsetzung pausiert: AGALL-<n>
Stand: <n>/<m> Schritte
Grund: <was fehlt oder unklar ist>
Optionen: 1. … 2. … 3. anderer Weg
```
