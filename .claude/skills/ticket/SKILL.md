---
name: ticket
description: Create a new Jira ticket in project AGALL through a short interview, or check and improve an existing one.
disable-model-invocation: true
argument-hint: "<idea> | AGALL-<n>"
---

# /ticket

Create or improve a Jira ticket in project `AGALL` through a short interview.

This file is the **master copy of the ticket templates**. Confluence only shows them. A PR that changes
them must say: "update Confluence (and the Jira default description, if used)".

Input: `$ARGUMENTS`

- If the input is exactly a ticket key (`AGALL-` followed by digits), use **mode B: check an existing ticket**.
- Otherwise the input is an idea; use **mode A: new ticket**. If it is empty, ask for the idea first.

## Rules for both modes

- Talk to the user in German, informal "du". The ticket text is German. The user may rarely code:
  explain technical terms in plain words when you use them.
- Ask **one question at a time**. Ask only what the template still needs; do not ask about things you
  can read from the repo or the ticket.
- Use the Atlassian MCP server (`atlassian` in `.mcp.json`) for Jira. If it is not connected or the user is
  not signed in, write the full draft for copy and paste instead and say how to connect (`/mcp`).
- **Never** create, edit, comment on or transition any Jira issue other than the one this session is about,
  and never change status, assignee or sprint. The only exceptions are sub-tickets and their links that the
  user confirmed in this session.
- Write to Jira **only after the user explicitly confirms the full draft** shown in this session.
- Never write to Confluence.

## Mode A: new ticket (`/ticket <idea>`)

1. **Work type.** Read the work types of project `AGALL` via the Atlassian MCP server. Propose one with
   a one-sentence reason and let the user confirm it:
   - **Story:** new or changed behaviour for users.
   - **Task:** technical work without visible user behaviour.
   - **Bug:** something does not work as intended.
2. **Category** (Story and Task only). Propose one of the five categories from
   `docs/adr/0003-product-boundary.md` with a one-sentence reason in plain words and let the user confirm it:
   Enablement, Auslesen öffentlich, Arbeitsdaten als Impulsgeber, Arbeitsdaten aktiv abfragen, Ausführen.
   Work data means `jira`, `confluence`, `outlook` or `calendar`. For the three last categories, add a mandatory
   acceptance criterion and do not drop it later:
   - Work data: „Standardmäßig aus, nur von Admins zuschaltbar: Gegeben eine Person ohne Freigabe für
     <Datenquelle>, wenn sie die Funktion nutzen will, dann steht sie ihr nicht zur Verfügung.“
     Replace `<Datenquelle>` with the concrete source, e.g. „Jira“.
   - „Ausführen“: „Standardmäßig aus, nur von Admins zuschaltbar: Gegeben eine Person ohne Freigabe für diese
     Aktion, wenn sie die Aktion auslösen will, dann führt smile sie nicht aus.“ Also add under „Offene Fragen“:
     „Braucht vor der Umsetzung ein eigenes ADR (ADR 0003).“
3. **Interview** one question at a time until every section of the template below is clear.
4. **Size.** If the goal cannot be stated in one sentence, or the work does not fit into one session
   (rule of thumb: more than about two days), propose a split: one parent ticket with the overall goal and
   the order of steps, plus one sub-ticket per step. Create sub-tickets only after confirmation, as children
   of the parent.
5. **Contract first.** If the split touches more than one service, the first sub-ticket is a small level-3
   ticket for the contract only (e.g. `models.py`, `schemas.py`, `openapi.json`, a stub in
   `e2e/mockApi.js`) with label `vertrag`. Every per-service level-2 sub-ticket gets an "is blocked by" link
   to it, so they can run in parallel once it is merged into `dev`. If no Jira tool for issue links is
   available, list the links for the user to set by hand.
6. **Level proposal.** Propose level 1, 2 or 3 with one sentence of reason, based on the section
   "Ticket levels" in the root `AGENTS.md`. For level 3, keep the business part complete (goal, scope,
   acceptance criteria); the technical details go into the change spec later, so do not ask about them here.
7. **Labels.** Set one label per affected lane, **only** from this list; never invent other labels:
   `frontend`, `backend`, `agent`, `mcp`, `datenbank`, `vertrag` (any change to `*/schemas.py`, `models.py`
   or `openapi.json`), `infra` (Docker, nginx, CI). `Betroffene Dienste` and the labels must match.
8. **Draft.** Show the full draft: work type, category, title, description, labels, and for a split all tickets and links.
9. **Create** only after explicit confirmation, then return each ticket key and link.

### Template: Story and Task

```markdown
## Ziel
Story: Als <Rolle> möchte ich <Funktion>, damit <Nutzen>.
Task: Was erreicht werden soll und warum.

## Kategorie
<Enablement | Auslesen öffentlich | Arbeitsdaten als Impulsgeber | Arbeitsdaten aktiv abfragen | Ausführen>: <ein Satz Begründung>

## Umfang
- …
(Wenn zwei Personen gleichzeitig im selben Dienst arbeiten könnten: genauen Bereich oder Komponente nennen,
z. B. „nur die Chat-Liste, nicht die Chat-Ansicht“.)

## Nicht Teil dieses Tickets
- …

## Akzeptanzkriterien
- Gegeben …, wenn …, dann …

## Betroffene Dienste
- frontend | backend | agent | mcp | datenbank | vertrag | infra

## Stufe (Vorschlag)
Stufe <1|2|3>: <ein Satz Begründung>

## Offene Fragen
- …
```

### Template: Bug

```markdown
## Problem
Ein Satz.

## Schritte zum Nachstellen
1. …

## Erwartetes Verhalten
…

## Tatsächliches Verhalten
…

## Umgebung
lokal oder live, Browser, Dienst

## Akzeptanzkriterien
- Gegeben die Schritte oben, wenn man sie ausführt, dann tritt der Fehler nicht mehr auf.
- Gegeben die Änderung, wenn die Tests laufen, dann reproduziert ein Regressionstest den Fehler und ist grün.
- …

## Betroffene Dienste
- …

## Stufe (Vorschlag)
Stufe <1|2|3>: <ein Satz Begründung>

## Offene Fragen
- …
```

### Acceptance criteria

- 2–5 criteria, each in the form "Gegeben …, wenn …, dann …". The mandatory criterion from mode A step 2 keeps
  its prefix „Standardmäßig aus, nur von Admins zuschaltbar:“ before „Gegeben“; never rewrite or drop that prefix.
- Each must be answerable with yes or no by someone who did not write the ticket. Rewrite vague words
  ("schnell", "benutzerfreundlich") into something observable.

## Mode B: check an existing ticket (`/ticket AGALL-<n>`)

1. Read the ticket and compare it with the template for its work type (sections, acceptance criteria,
   labels, level, size). For a Story or Task, also check that it names its category and, for work data or
   „Ausführen“, contains the mandatory criterion from mode A step 2.
2. List what is missing or not testable, and ask only about those gaps, one question at a time.
3. Show the improved description (and labels, if they change).
4. Update the description of **exactly this issue** only after explicit confirmation. If the ticket is too
   big, propose the split as in mode A and create nothing until the user confirms.
