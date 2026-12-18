# 0006: Microsoft Graph via delta polling for mail and appointment briefings

- Date: 2026-12-18
- Status: Accepted

## Context

smile should notice new Outlook mails and calendar appointments and show a short summary with an AI recommendation
(AGALL-144). Checking "is there anything new?" happens every few minutes for every connected person, while new items
are rare. An MCP server would load tools and run an LLM on every check, which is slow and costs money for nothing.
Personal Microsoft accounts (e.g. `outlook.com`) do not support app-only access; each person must sign in themselves.

## Decision

- The **backend** checks Microsoft Graph itself with **delta queries** (`/me/mailFolders/inbox/messages/delta`,
  `/me/calendarView/delta`) and keeps the `deltaLink` per person. An empty delta ends the check: no agent call, no LLM.
- Only new items go to the agent (`POST /briefings`): subject, sender, time and a preview of at most 255 characters.
  The briefing agent has **no tools**, because mail text is untrusted and may contain instructions (prompt injection).
- Each person connects their own Microsoft account with the OAuth authorization code flow (PKCE, tenant `consumers`)
  and only the read scopes `Mail.Read`, `Calendars.Read`, `offline_access`, `User.Read`. The refresh token is stored
  encrypted; the frontend never sees a token.
- No raw mail text is stored; only subject or title and the generated card.
- The check runs as a background task inside the backend container (one process), like the home insights.
- Product boundary (ADR 0003): category 4 „Arbeitsdaten aktiv abfragen“. A source is checked only for people with an
  admin grant who switched it on, and only after they connected their account.

## Alternatives considered

- Outlook/calendar MCP server: loads tools and runs the LLM on every check; heavier than asking Graph for a delta.
- Graph change notifications (webhooks): need a public callback and subscriptions renewed every few days.
- App-only access (client credentials): not available for personal Microsoft accounts.
- A separate worker container: unnecessary while the backend runs one process; the watcher can move there later.

## Consequences

- Checking costs one small HTTP call per person and source; the LLM runs only when something is new.
- The backend holds Microsoft refresh tokens and needs an encryption key and an Entra app registration (AGALL-146).
- Scaling the backend to several processes needs a lock or a worker container, or checks run twice.
- Outlook and calendar in chat (MCP) stay separate and are not part of this decision.

---

- [x] Does this decision change the architecture overview (C4) in Confluence? Yes: the backend now calls Microsoft
      Graph. Update the Confluence page "SMILE Architektur (C4 Modell)" when AGALL-146 is merged.
