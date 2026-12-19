# 0003: Product boundary – work data is off by default

- Date: 2026-12-05
- Status: Accepted

## Context

smile is an enablement platform: it helps people learn to work with AI. Through MCP it can also reach work data
such as Jira and Confluence, and more sources (Outlook, calendar) are planned. Without a written boundary every new
ticket re-argues how far smile may go with that data, and features that read personal work data could reach
everyone by default. AGALL-98 makes work data an admin-approved opt-in per person and data source; this ADR records
the rule behind it.

## Decision

**Guiding principle:** work data may decide which learning impulse smile gives, but must never be the answer itself.
(German original: „Arbeitsdaten dürfen bestimmen, welchen Lernimpuls smile gibt, aber nie selbst die Antwort sein.“)

Every feature belongs to exactly one of five categories:

| # | Category | What it means | Allowed |
|---|---|---|---|
| 1 | Enablement (Enablement) | Learning content, explanations and exercises without external data. | Always. |
| 2 | Public read (Auslesen öffentlich) | Reading public sources. | Without approval. |
| 3 | Work data as trigger (Arbeitsdaten als Impulsgeber) | Work data only chooses which learning impulse smile shows. | Off by default; only admins can enable it per person and data source. |
| 4 | Work data on request (Arbeitsdaten aktiv abfragen) | The person asks about their own work data in chat. | Off by default; only admins can enable it per person and data source. |
| 5 | Execute (Ausführen) | smile acts in other systems: creates, changes or sends something. | Not built. A ticket in this category needs its own ADR first. |

Category 4 is the one deliberate exception to the guiding principle: the work data is the answer. It is allowed only
because an admin has to enable it for each person and data source.
Category 5 does not lift the "Never" rule on write access to Jira and Confluence in the root `AGENTS.md`.

**Data sources** (`ServiceId` in `backend/app/schemas.py` and `agent/agent_service/schemas.py`):

- Work data: `jira`, `confluence`, `outlook`, `calendar`.
  Briefings on new Outlook mails and appointments (AGALL-144, ADR 0006) are category 4.
- Public: `artificial_analysis`, `microsoft_learn`, `microsoft_roadmap`, `openai_docs` , `claude_docs`.

A PR that adds a `ServiceId` classifies it here in the same PR. For new sources, ADR 0005 moves this
classification into the service's `category`.

**Decision gate:** every new Story or Task names its category (`/ticket` asks for it). A ticket in category 3, 4 or 5
gets the mandatory acceptance criterion „Standardmäßig aus, nur von Admins zuschaltbar“. A ticket in category 5 also
lists the missing ADR under „Offene Fragen“.

## Alternatives considered

- **All data sources on for everyone:** reaches personal work data without anyone deciding it, and turns smile into
  a work tool instead of an enablement platform.
- **A separate admin product or login:** more surface to secure and maintain; AGALL-98 puts the admin role on the
  existing user instead.
- **No written rule:** every ticket would re-argue the boundary, and AI coding agents would have nothing to check against.

## Consequences

- New features have a clear, checkable place; `/ticket` and reviewers can test against the table above.
- Work data needs an admin role, per-person approvals and an audit log (AGALL-100, AGALL-101, AGALL-102).
  Since AGALL-101 the backend enforces the gate: `PATCH /api/me` refuses work data sources without a grant (`403`),
  and the agent only gets sources that are switched on and public or granted. Revoking a grant also switches the
  source off. The first admin is made with `python -m scripts.admin make-admin <email>` in the backend container.
- Whether Outlook and calendar count as work data still awaits the supervisor's confirmation; if the answer differs,
  a follow-up ADR changes the list.

---

- [x] Does this decision change the architecture overview (C4) in Confluence? No; it adds no service or connection.
