# AGALL-121: Adopt /explore and rework /ticket after OpenSpec propose

Ref: AGALL-121 (goal, scope and acceptance criteria live in Jira; do not copy them here)

## Goal
Ideas get thought through in `/explore` before a ticket exists, and `/ticket` keeps what was learned in a second,
technical part of the Jira ticket instead of throwing it away.

## Comparison with OpenSpec (read 2026-12-10, Fission-AI/OpenSpec `main` @ `4c2da48`, MIT)

Sources: `skills/openspec-explore/SKILL.md`, `skills/openspec-propose/SKILL.md`, `LICENSE`.

**explore → `/explore`**

| OpenSpec explore | Ours |
| --- | --- |
| Stance: curious, open threads, visual, adaptive, patient, grounded | Take over, translated to German conversation |
| "Planning a change": read code before asking, follow dependencies, one focused question with why, grounded recommendation, keep decisions in the conversation, separate confirmed / proposed / open | Take over |
| "Answering questions is never consent to write"; offer capture, ask yes/no, wait for a separate message | Take over; capture means "type `/ticket`", never code or a Jira write from inside `/explore` |
| ASCII-only diagrams | Take over |
| Entry points (vague idea, specific problem, stuck mid-implementation, compare options) | Take over with smile examples |
| Optional "What we figured out" summary | Take over, ending with „Tippe `/ticket`, wenn daraus ein Ticket werden soll“ |
| `openspec list`, `list --specs`, `show`, `config.yaml`, store selection, project check | Replace with our context: root and service AGENTS.md, `docs/adr/` (esp. 0003), `*/schemas.py`, `backend/openapi.json`, `changes/`, open Jira tickets (read only, JQL) |
| Capture into `proposal.md` / `specs/` / `design.md` / `tasks.md`, `openspec new change`, lifecycle actions | Drop. Capture target is the Jira ticket via `/ticket`; level 3 later via the change spec |
| `allowed-tools: Bash(openspec:*)` | Drop. Write ban is a rule in the skill plus `defaultMode: "default"` (already set) |

**propose → `/ticket`**

| OpenSpec propose | Ours |
| --- | --- |
| Planning boundary: creates planning artifacts only, never code, stop afterwards | Take over: `/ticket` never writes code and never starts implementation |
| Ask only about ambiguity that changes scope, observable behaviour, compatibility or acceptance criteria; record minor points as assumptions | Take over („Annahmen“ in part 2) |
| Inspect relevant code, tests, config and docs before drafting; separate observed behaviour from assumptions; surface conflicts instead of silently deciding | Take over (before the draft, read-only, proportional) |
| Do the discovery now, no generic "explore the codebase" tasks | Take over: part 2 names concrete files |
| Artifacts proposal / specs / design / tasks, schemas, `openspec instructions`, status loop | Drop. Replaced by the two-part ticket; level 3 keeps `changes/` |
| Context and rules are constraints, not content to copy | Take over: do not copy AGENTS.md rules into tickets |
| "Change with that name already exists → continue or new?" | Becomes: search Jira for similar open tickets, link them, ask whether a new one is needed |

Not in OpenSpec, ours: brake on unripe ideas and suggest `/explore`; `/ticket` without argument uses an
exploration from the same chat; work types, ADR 0003 category (product changes only), mandatory work-data
criterion, split and contract-first, label list, confirm-before-write, German „du“.

## Affected services and files
- `.claude/skills/explore/SKILL.md` (new), `.claude/skills/explore/LICENSE` (new, MIT text + Fission AI copyright)
- `.claude/skills/ticket/SKILL.md` (rework; stays master copy of the templates)
- `docs/adr/0001-agents-md-single-source-of-truth.md` ("why in Jira, how in change spec" → levels 1/2: part 2 is a
  one-off change record; level 3: change spec as before)
- `AGENTS.md` (root): part 2 and the level-3 hints in "Ticket levels", `/explore` in "References"; still 213 lines
  (`disable-model-invocation` hides the skill description from Claude, so AGENTS.md is where Claude learns to suggest it)

## Design decisions
- **Two-part ticket.** Part 1 for everyone: Zusammenfassung, Kategorie, Betroffene Dienste, Stufe, Nicht Teil
  dieses Tickets, Offene Fragen. Then `---` and the heading `# Details für die Umsetzung`. Part 2 (level 1/2):
  Akzeptanzkriterien, Ansatz und Entscheidungen, Verworfene Optionen, Betroffene Stellen im Code, Annahmen,
  Risiken. Level 3: only Akzeptanzkriterien, Verworfene Optionen, the link `changes/AGALL-<n>-<topic>.md` and
  „Hinweise für die Change Spec“.
- **Hinweise für die Change Spec (level 3, decided 2026-12-10).** At most 8 bullets (2 are fine for a small ticket): chosen approach, affected
  files, risks, open technical questions. No written-out sections. Ends with the sentence „Wird nach Anlegen der
  Change Spec nicht mehr gepflegt.“ Whoever writes the change spec takes them over and checks them against the
  current code (rule in root AGENTS.md, level 3; `/work` from AGALL-120 will do it); after that only the spec counts.
  Bug: „Zusammenfassung“ holds the problem in one sentence, followed by Schritte, Erwartet, Tatsächlich, Umgebung;
  its category is named without asking (or „keine (Fehlerbehebung)“) and gets no mandatory criterion.
- **Plain heading, not an expand block** (answers the ticket's open question). The Jira MCP can write expands
  only via HTML; reads then come back as HTML instead of markdown, which costs tokens and makes `/ticket AGALL-<n>`
  edits fragile. AGALL-120/121 already use the plain heading.
- **Category** only for Stories and for Tasks that change product behaviour; otherwise
  „keine (Prozess/Tooling)“ without asking.
- **Similar tickets:** before the draft, one `searchJiraIssuesUsingJql` over open AGALL issues with key words of
  the idea; name hits with link and ask whether a new ticket is needed. Read-only, already allowed.
- **Brake:** if the idea is vague or has several fundamentally different solutions, `/ticket` says why, suggests
  `/explore` and creates nothing.
- **`/explore` only by hand (decided):** `disable-model-invocation: true` like `/ticket` (field name checked against
  the current Claude Code docs during implementation). Claude may suggest `/explore` for a vague idea; a person
  starts it.
- **Old tickets (decided):** the new format is for new tickets only; no bulk rewrite. `/ticket AGALL-<n>` may move
  an open old ticket into the new format only when the user asks for it, never on its own.
- **Licence:** `LICENSE` file next to the skill plus a short header line in `SKILL.md` naming source, commit and
  "adapted, MIT". Same pattern is reused by AGALL-120.
- `.claude/settings.json` unchanged.

## Contract changes (before → after)
- None. No schemas, models or `openapi.json` change.

## Migration and risk
- No migration. Old tickets stay in the old format.
- Write ban in `/explore` depends on the permission mode (see Jira, Risiken).
- Templates get longer: the skill tells the agent to keep part 2 to a few lines per section.
- AGALL-120 depends on this PR (format, licence pattern); both touch `AGENTS.md` and `.claude/`.

## Technical checks
- `make check-hooks` (no `scripts/` change, but cheap), `make check-contracts`, `bash scripts/ci-guard.sh`.
- No automated tests for skills. The PR lists one short trial run per acceptance criterion (prompt used, what
  happened), run in a fresh session after the skills are written. No Jira writes during trial runs; drafts only.

## Tasks
- [x] Write `.claude/skills/explore/SKILL.md` and `LICENSE` (`disable-model-invocation` and `license` checked
      against code.claude.com/docs/en/skills on 2026-12-10).
- [x] Rework `.claude/skills/ticket/SKILL.md` (flow, Story/Task/Bug templates, level-3 variant, mode B).
- [x] Update ADR 0001 (amendment section).
- [x] Update `AGENTS.md` without making it longer.
- [x] Trial run per acceptance criterion (done by the ticket owner, 2026-12-10; checklist in the PR).
- [x] PR note: „Confluence aktualisieren: Workflow-Seite Abschnitt 6, Architektur-Seite (Quellen der Wahrheit),
      Ticket-Vorlagen (und ggf. die Jira-Standardbeschreibung)“.
- [x] Independent review via `.claude/agents/code-reviewer.md` (result in the PR); move this spec to `changes/archive/`.

## Open questions
- None. Decided on 2026-12-10: level-3 hints (short, with expiry), `/explore` by hand only, new format for new
  tickets only (old open tickets on request).
- The level-3 hints first deviated from the Jira ticket; AC 5 and „Stufe 3 ohne Doppelpflege“ in AGALL-121 were
  updated on 2026-12-10, so there is no deviation left.
