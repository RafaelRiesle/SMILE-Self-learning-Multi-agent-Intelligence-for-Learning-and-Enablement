---
name: ticket
description: Create a new Jira ticket in project AGALL through a short interview, or check and improve an existing one.
disable-model-invocation: true
argument-hint: "[<idea> | AGALL-<n>]"
---

# /ticket

Create or improve a Jira ticket in project `AGALL`. The ticket has two parts: part 1 for everyone (also partners
who do not code), part 2 with the details for the implementation, so the next agent does not have to read and
weigh everything again.

This file is the **master copy of the ticket templates**. Confluence only shows them. A PR that changes
them must say: "update Confluence (and the Jira default description, if used)".

The flow borrows from OpenSpec `propose` (Fission-AI/OpenSpec, MIT): read the code before drafting, ask only what
changes the outcome, record the rest as assumptions, name conflicts instead of deciding them silently.

Input: `$ARGUMENTS`

- Exactly a ticket key (`AGALL-` followed by digits): **mode B, check an existing ticket**.
- Any other text: an idea; **mode A, new ticket**.
- Empty: if this chat already explored an idea (`/explore` or an earlier discussion), use **mode A** with that
  conversation as input and say in one sentence what you took from it. Otherwise ask for the idea first.

## Rules for both modes

- Talk to the user in German, informal "du". The ticket text is German. The user may rarely code:
  explain technical terms in plain words when you use them.
- **Planning only.** `/ticket` writes no code, edits no repo files and never starts the implementation, even if
  the idea asks for it. It ends with the ticket.
- Ask **one question at a time**, and only about points that change the **scope, the visible behaviour or the
  acceptance criteria**. Do not ask what you can read from the repo, the ticket or this chat. Write smaller
  points as assumptions into „Annahmen“ instead of asking.
- Use the Atlassian MCP server (`atlassian` in `.mcp.json`) for Jira. If it is not connected or the user is
  not signed in, write the full draft for copy and paste instead and say how to connect (`/mcp`).
- **Never** create, edit, comment on or transition any Jira issue other than the one this session is about,
  and never change status, assignee or sprint. The only exceptions are sub-tickets and their links that the
  user confirmed in this session.
- Write to Jira **only after the user explicitly confirms the full draft** shown in this session.
- Never write to Confluence.

## Mode A: new ticket (`/ticket <idea>`)

1. **Ripe enough?** If the idea is still vague (the goal does not fit into one sentence yet) or there are several
   fundamentally different ways to solve it and nobody has chosen one, say why in one or two sentences, suggest
   „Tippe `/explore <Idee>`, um das erst zu durchdenken“, and stop without a draft. Skip this when the input comes
   from an exploration that settled the approach.
2. **Read before drafting.** Read the code, tests, config and docs the idea touches: the root and service
   `AGENTS.md`, `docs/adr/` (above all 0003), `*/schemas.py`, `backend/openapi.json`, `changes/`. Read-only and in
   proportion to the idea. Keep apart what you observed, what you assume and what is new. If the idea conflicts
   with the code or a rule, name the conflict and the file and ask; do not silently pick a side.
3. **Similar tickets.** Search open tickets with `searchJiraIssuesUsingJql`, e.g.
   `project = AGALL AND statusCategory != Done AND text ~ "<Stichwort>"` (two or three key words). If one has a
   similar goal, name it with its link and ask whether a new ticket is really needed or the existing one should
   be improved (`/ticket AGALL-<n>`).
4. **Work type.** Read the work types of project `AGALL` via the Atlassian MCP server. Propose one with
   a one-sentence reason and let the user confirm it:
   - **Story:** new or changed behaviour for users.
   - **Task:** technical work without visible user behaviour.
   - **Bug:** something does not work as intended.
5. **Category** (only for a Story, or a Task that changes product behaviour). Propose one of the five categories
   from `docs/adr/0003-product-boundary.md` with a one-sentence reason in plain words and let the user confirm it:
   Enablement, Auslesen öffentlich, Arbeitsdaten als Impulsgeber, Arbeitsdaten aktiv abfragen, Ausführen.
   For a process, tooling or docs ticket write „keine (Prozess/Tooling)“ and do not ask. For a Bug, name the
   category of the affected function if the code makes it clear, otherwise „keine (Fehlerbehebung)“; do not ask.
   „keine (Prozess/Tooling)“ is only for changes to the repo's process, tooling or docs: anything that touches work
   data (`jira`, `confluence`, `outlook`, `calendar`) or lets smile execute an action always gets a category and the
   mandatory criterion below, even if it is "technical" and has no new UI.
   The mandatory criteria below are for Stories and Tasks only; a Bug does not get them.
   Work data means `jira`, `confluence`, `outlook` or `calendar`. For the three last categories, add a mandatory
   acceptance criterion and do not drop it later:
   - Work data: „Standardmäßig aus, nur von Admins zuschaltbar: Gegeben eine Person ohne Freigabe für
     <Datenquelle>, wenn sie die Funktion nutzen will, dann steht sie ihr nicht zur Verfügung.“
     Replace `<Datenquelle>` with the concrete source, e.g. „Jira“.
   - „Ausführen“: „Standardmäßig aus, nur von Admins zuschaltbar: Gegeben eine Person ohne Freigabe für diese
     Aktion, wenn sie die Aktion auslösen will, dann führt smile sie nicht aus.“ Also add under „Offene Fragen“:
     „Braucht vor der Umsetzung ein eigenes ADR (ADR 0003).“
6. **Interview** one question at a time until every section of the template is clear (see the rules above on
   what to ask). After an exploration, fill both parts from what was discussed and ask only about the gaps.
7. **Size.** If the goal cannot be stated in one sentence, or the work does not fit into one session
   (rule of thumb: more than about two days), propose a split: one parent ticket with the overall goal and
   the order of steps, plus one sub-ticket per step. Create sub-tickets only after confirmation, as children
   of the parent.
8. **Contract first.** If the split touches more than one service, the first sub-ticket is a small level-3
   ticket for the contract only (e.g. `models.py`, `schemas.py`, `openapi.json`, a stub in
   `e2e/mockApi.js`) with label `vertrag`. Every per-service level-2 sub-ticket gets an "is blocked by" link
   to it, so they can run in parallel once it is merged into `dev`. If no Jira tool for issue links is
   available, list the links for the user to set by hand.
9. **Level proposal.** Propose level 1, 2 or 3 with one sentence of reason, based on the section
   "Ticket levels" in the root `AGENTS.md`. The level decides the shape of part 2 (see the templates).
10. **Labels.** Set one label per affected lane, **only** from this list; never invent other labels:
    `frontend`, `backend`, `agent`, `mcp`, `datenbank`, `vertrag` (any change to `*/schemas.py`, `models.py`
    or `openapi.json`), `infra` (Docker, nginx, CI). `Betroffene Dienste` and the labels must match; a
    process or tooling ticket may have no label.
11. **Draft.** Show the full draft: work type, category, title, both parts of the description, labels, and for a
    split all tickets and links.
12. **Create** only after explicit confirmation, then return each ticket key and link.

## Templates

Part 1 is for everyone: plain German, no file names unless they are the subject. Part 2 starts after the line
`---` with the heading „Details für die Umsetzung“ (a plain heading, not a collapsible block).

### Story and Task, level 1 and 2

```markdown
## Zusammenfassung
Story: Als <Rolle> möchte ich <Funktion>, damit <Nutzen>.
Task: Was erreicht werden soll und warum, in zwei bis vier Sätzen.

## Kategorie
<Enablement | Auslesen öffentlich | Arbeitsdaten als Impulsgeber | Arbeitsdaten aktiv abfragen | Ausführen>: <ein Satz Begründung>
(oder: keine (Prozess/Tooling))

## Betroffene Dienste
- frontend | backend | agent | mcp | datenbank | vertrag | infra
(Wenn zwei Personen gleichzeitig im selben Dienst arbeiten könnten: genauen Bereich nennen,
z. B. „nur die Chat-Liste, nicht die Chat-Ansicht“.)

## Stufe (Vorschlag)
Stufe <1|2>: <ein Satz Begründung>

## Nicht Teil dieses Tickets
- …

## Offene Fragen
- …

---

# Details für die Umsetzung

## Akzeptanzkriterien
- Gegeben …, wenn …, dann …

## Ansatz und Entscheidungen
- …

## Verworfene Optionen
- <Option>: <Grund>

## Betroffene Stellen im Code
- `<Pfad>` (<was sich ändert>)

## Annahmen
- …

## Risiken
- …
```

### Story and Task, level 3

Part 1 as above, with „Stufe 3“. The approach lives in the change spec that is written when the work starts, so
part 2 holds only:

```markdown
---

# Details für die Umsetzung

## Akzeptanzkriterien
- Gegeben …, wenn …, dann …

## Verworfene Optionen
- <Option>: <Grund>

## Change Spec
`changes/<Ticketnummer>-<thema>.md` (wird zu Beginn der Umsetzung angelegt)

### Hinweise für die Change Spec
- Ansatz: …
- Betroffene Dateien: …
- Risiko: …
- Offene technische Frage: …

Wird nach Anlegen der Change Spec nicht mehr gepflegt.
```

„Hinweise für die Change Spec“ holds at most 8 short bullets (chosen approach, affected files, risks, open
technical questions), never written-out sections. It exists so that what an exploration found is not lost
before the change spec is written; leave it out if there is nothing to hand over. Keep `<Ticketnummer>`
as a placeholder in the link: the key does not exist before creation, and the spec file is named when work starts.

### Bug

Part 1 adds the bug sections after „Zusammenfassung“; part 2 follows the Story/Task template for the level.

```markdown
## Zusammenfassung
Das Problem in einem Satz.

## Schritte zum Nachstellen
1. …

## Erwartetes Verhalten
…

## Tatsächliches Verhalten
…

## Umgebung
lokal oder live, Browser, Dienst

## Kategorie
<Kategorie der betroffenen Funktion> | keine (Fehlerbehebung)

## Betroffene Dienste
- …

## Stufe (Vorschlag)
Stufe <1|2|3>: <ein Satz Begründung>

## Nicht Teil dieses Tickets
- …

## Offene Fragen
- …

---

# Details für die Umsetzung

## Akzeptanzkriterien
- Gegeben die Schritte oben, wenn man sie ausführt, dann tritt der Fehler nicht mehr auf.
- Gegeben die Änderung, wenn die Tests laufen, dann reproduziert ein Regressionstest den Fehler und ist grün.
- …

(Level 1/2: Ansatz und Entscheidungen, Verworfene Optionen, Betroffene Stellen im Code, Annahmen, Risiken.
Level 3: Verworfene Optionen, Change Spec und Hinweise wie oben.)
```

### Writing part 2

- Keep it short: a few lines per section. Name concrete files and functions, not "explore the codebase".
- Part 2 is a one-off change record for the next agent. It is not maintained after the ticket is done; code and
  contract tests stay the technical truth.
- Do not copy rules from `AGENTS.md` or the ADRs into the ticket; refer to the file.
- Keep every section of the template; if one has nothing to say, write „keine“. Only exception: the optional
  „Hinweise für die Change Spec“ (level 3).

### Acceptance criteria

- 2–5 criteria, each in the form "Gegeben …, wenn …, dann …". The mandatory criterion from mode A step 5 keeps
  its prefix „Standardmäßig aus, nur von Admins zuschaltbar:“ before „Gegeben“; never rewrite or drop that prefix.
- Each must be answerable with yes or no by someone who did not write the ticket. Rewrite vague words
  ("schnell", "benutzerfreundlich") into something observable.

## Mode B: check an existing ticket (`/ticket AGALL-<n>`)

1. Read the ticket and the code it touches (as in mode A step 2), then compare the ticket with the template for
   its work type and level (sections, acceptance criteria, labels, level, size). For a Story or a Task that
   changes product behaviour, also check that it names its category and, for work data or „Ausführen“,
   contains the mandatory criterion from mode A step 5.
2. **Old format** (no part 2, e.g. „Ziel“ / „Umfang“): check it against what it has. Move it into the two-part
   format only if the user asks for that; never on your own.
3. List what is missing or not testable, and ask only about those gaps, one question at a time.
4. Show the improved description (and labels, if they change).
5. Update the description of **exactly this issue** only after explicit confirmation. If the ticket is too
   big, propose the split as in mode A and create nothing until the user confirms.
