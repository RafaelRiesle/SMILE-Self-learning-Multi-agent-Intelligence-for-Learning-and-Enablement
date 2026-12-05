# AGALL-99: Product boundary ADR, AGENTS.md rule and category gate in `/ticket`

Ref: AGALL-99, part of AGALL-98 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal

Record smile's product boundary and decision gate in an ADR and make `/ticket` ask every new ticket for its category.

## Affected services and files

No service code changes. Docs and team tooling only:

- `docs/adr/0003-product-boundary.md` (new)
- `AGENTS.md` (root): one new line under "Always"
- `.claude/skills/ticket/SKILL.md`: category question in mode A, `## Kategorie` section in the Story/Task
  template, category check in mode B ("Ask first": `.claude/` affects the whole team)

## Contract changes (before → after)

- None. `ServiceId` in `backend/app/schemas.py` and `agent/agent_service/schemas.py` stays as is; the ADR only
  classifies its existing values: work data = `jira`, `confluence`, `outlook`, `calendar`; public = `artificial_analysis`.

## Planned content

### ADR 0003 (English, German terms in parentheses so Jira/Confluence readers recognise them)

- **Guiding principle (Leitsatz):** "Work data may decide which learning impulse smile gives, but must never be the
  answer itself." (German original: „Arbeitsdaten dürfen bestimmen, welchen Lernimpuls smile gibt, aber nie selbst
  die Antwort sein.“)
- **Five categories:**
  1. **Enablement:** learning content, explanations, exercises; no external data. Always allowed.
  2. **Public read (Auslesen öffentlich):** read public sources, today `artificial_analysis`. Allowed without approval.
  3. **Work data as trigger (Arbeitsdaten als Impulsgeber):** work data only chooses which learning impulse to show.
     Default off, only admins can enable it per person and data source.
  4. **Work data on request (Arbeitsdaten aktiv abfragen):** the user asks about their work data in chat (today's
     Jira/Confluence MCP). Default off, only admins can enable it per person and data source. This is the one
     deliberate exception to the guiding principle and is why it is gated.
  5. **Execute (Ausführen):** smile acts in other systems (create, change, send). Not built. A ticket in this
     category needs its own ADR first; the "Never" rule on Jira/Confluence write access stays in force.
- **Work data sources:** `jira`, `confluence`, `outlook`, `calendar`. Public: `artificial_analysis`.
  A new `ServiceId` must be classified in this ADR in the same PR that adds it.
- **Decision gate:** every new ticket names its category. Categories 3–5 get the mandatory acceptance criterion
  „Standardmäßig aus, nur von Admins zuschaltbar“.
- **Alternatives considered:** all data on for everyone (contradicts the enablement goal and data protection);
  a separate admin product/login (out of scope in AGALL-98, more surface); no written rule (every ticket
  re-argues the boundary).
- **Consequences:** AGALL-100/101/102 implement the gate; the C4 checkbox is answered "No" (no architecture change).

### Root `AGENTS.md`, new line under "Always"

```markdown
- Product boundary (`docs/adr/0003-product-boundary.md`): every feature belongs to one of its five categories.
  Features that use work data (`jira`, `confluence`, `outlook`, `calendar`) or execute actions are off by default
  and only admins can enable them per person and data source.
```

### `.claude/skills/ticket/SKILL.md`

- Mode A, new step after "Work type" (before the interview): **Category.** Propose one of the five categories from
  ADR 0003 with a one-sentence reason in plain words and let the user confirm it. For work data (3, 4) or execute (5)
  add the acceptance criterion „Gegeben eine Person ohne Freigabe, wenn sie die Funktion nutzt, dann ist sie
  standardmäßig aus und nur von Admins zuschaltbar.“ For execute, also note in „Offene Fragen“ that an ADR is needed first.
- Story/Task template: new section after „Ziel“:
  ```markdown
  ## Kategorie
  <Enablement | Auslesen öffentlich | Arbeitsdaten als Impulsgeber | Arbeitsdaten aktiv abfragen | Ausführen>: <ein Satz Begründung>
  ```
- Bug template: no category (a bug fixes existing behaviour of a feature that already has one).
- Mode B, step 1: also check that a Story/Task has a category and, for 3–5, the mandatory criterion.

## Migration and risk

- No DB migration, no runtime change.
- Risk: the template change must be mirrored in Confluence (the skill says so); the PR will say
  "update Confluence (and the Jira default description, if used)".
- `.claude/` change: needs approval by a second person before merge (AC 3).

## Technical checks

- `make check-contracts` and `make check-hooks` (no service changed, so no `check-<service>`).
- Manual: `/ticket` with an idea that uses Jira data shows the category step and the mandatory criterion in the draft (AC 2).
- Manual: `docs/adr/0003-product-boundary.md` contains the guiding principle and all five categories (AC 1).

## Tasks

- [x] Write `docs/adr/0003-product-boundary.md` from `docs/adr/TEMPLATE.md`
- [x] Add the line to root `AGENTS.md` under "Always"
- [x] Update `.claude/skills/ticket/SKILL.md` (mode A step, template section, mode B check)
- [x] Run `make check-contracts` and `make check-hooks`
- [x] Move this spec to `changes/archive/`
- [x] Open PR into `dev` with Confluence note and second-person review request

## Decisions (open questions answered at approval, 2026-12-05)

- Outlook and calendar are recorded as work data now; the ADR is "Accepted" and notes that a follow-up ADR changes
  the list if the supervisor decides otherwise.
- Category 4 (work data on request) is described as the one deliberate exception to the guiding principle, allowed
  only because an admin has to enable it.
- The mandatory criterion in `/ticket` starts with the exact phrase „Standardmäßig aus, nur von Admins zuschaltbar“
  followed by a testable Gegeben/wenn/dann sentence.
