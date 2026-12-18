# AGALL-146: Backend: connect a Microsoft account and check for new items

Ref: AGALL-146 (goal, scope and acceptance criteria live in Jira; do not copy them here). Epic: AGALL-144.
Base branch: `mail-calender-provider` (epic branch; AGALL-145 is merged there).

Level 3 instead of the ticket's 2: the ticket needs a new dependency (`cryptography`) and new variables in
`docker-compose.yaml`; both are "Ask first" (root `AGENTS.md`, "Ticket levels").

## Goal

Replace the AGALL-145 stubs with a working Microsoft sign-in and a background check that turns new mails and
appointments into briefing cards, and calls the agent only when something is new.

## Affected services and files

- `backend/app/microsoft.py` (new): `TokenCipher` (Fernet), `MicrosoftOAuth` (authorize URL with PKCE, code exchange,
  token refresh), `GraphClient` (`/me`, mail and calendar delta), `MicrosoftConnections` (connect, finish, status,
  disconnect), dataclasses `GraphItem`, `DeltaPage`, `TokenSet`, error `MicrosoftAuthError`
- `backend/app/briefings.py` (new): `BriefingWatcher` (background loop like `InsightsService`, `check_all()`)
- `backend/app/routers/microsoft.py`, `backend/app/routers/briefings.py`: stubs → real endpoints
- `backend/app/agent_client.py`: `briefings()` takes typed items and returns typed results (review nit from AGALL-145)
- `backend/app/main.py`: build cipher, OAuth/Graph clients (injectable `microsoft_transport` for tests), watcher
- `backend/app/settings.py`, `.env.template`, `backend/.env.example`, `docker-compose.yaml` (variables only)
- `backend/pyproject.toml`, `backend/uv.lock`: `uv add cryptography`
- Tests: `backend/tests/conftest.py` (`FakeMicrosoft` on `httpx.MockTransport`), `tests/test_microsoft.py`,
  `tests/test_briefings.py`, `tests/routers/test_microsoft.py`, `tests/routers/test_briefings.py`,
  `tests/contracts/test_agent_contract.py` (call `briefings()` with the new types)
- Docs: `backend/AGENTS.md` (rule: Microsoft tokens only through `TokenCipher`, never logged), ADR 0006 unchanged

## Contract changes (before → after)

- None in `schemas.py`, `models.py` or `openapi.json` apart from the callback's docstring text (AGALL-145 nit 1:
  "redirect back to the data sources settings"); `openapi.json` is regenerated for that line.
- AGALL-145 nit 3: the callback does not declare `error_description` (a long text would turn the redirect into a
  422); the comment now says so. It is never read or logged.
- Behaviour of the endpoints (as documented in AGALL-145):
  - `GET /api/microsoft`: `not_connected` without a row, otherwise state, account email, last check.
  - `POST /api/microsoft/connect`: `403` „Für Outlook und Kalender fehlt dir die Freigabe. Frag einen Admin.“ without
    a grant for Outlook or calendar (`ServiceAccess.is_granted`); `503` „Die Microsoft-Anbindung ist noch nicht
    eingerichtet.“ if the variables are missing; otherwise a new `microsoft_oauth_states` row (state hash, PKCE
    verifier, 10 minutes) and the authorize URL.
  - `GET /api/microsoft/callback`: checks state (hash, same user, not expired, used once), exchanges the code, reads
    the account email from `/me`, stores the encrypted refresh token, then `302` to
    `{public_url}/einstellungen/datenquellen?microsoft=connected`; every failure → `?microsoft=error`.
  - `DELETE /api/microsoft`: deletes connection, pending states and the person's briefings; `204`.
  - `GET /api/briefings`: the person's newest 20 cards, only from sources `ServiceAccess.usable` returns.

## Watcher (how a check works)

1. Every `BRIEFING_INTERVAL_MINUTES` (default 5), only if Microsoft is configured; one check at a time per process.
2. For each connection in state `connected`: the person's usable sources among `outlook`, `calendar`
   (`ServiceAccess.usable`). None → skip without any Graph call (AC 1).
3. Refresh the access token; Microsoft may send a new refresh token, which is stored encrypted. `invalid_grant` or
   401 → state `reconnect_required`, log the user id only, never a token (AC 4).
4. Per source: no delta link yet → baseline: page through the delta, store the link, create no cards (old mails are
   not summarized). Otherwise fetch the changes. Calendar delta uses a fixed window: now to now + 14 days, set at
   baseline (risk from the ticket).
5. New items are: not `@removed`, created after the connection was made (`receivedDateTime` / `createdDateTime`), and
   not yet a card (unique key). Read flags and other updates of old items are ignored.
6. No new items → no agent call (AC 2). Otherwise commit, then one `POST /briefings` with at most 20 items, insert
   the cards, store the new delta link (AC 3). Agent failure → keep the old delta link, so the items come again.

## Migration and risk

- No migration (tables come from AGALL-145, migration 0007).
- New dependency `cryptography` (Fernet, symmetric encryption); `MS_TOKEN_KEY` is a Fernet key
  (`python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`). Losing or changing
  the key means everyone has to connect again; the watcher marks undecryptable tokens `reconnect_required`.
- `docker-compose.yaml`, backend only: `SMILE_MS_CLIENT_ID: ${MS_CLIENT_ID:-}`, `SMILE_MS_CLIENT_SECRET`,
  `SMILE_MS_TOKEN_KEY`, `SMILE_BRIEFING_INTERVAL_MINUTES: ${BRIEFING_INTERVAL_MINUTES:-5}`. All optional: empty values
  switch the feature off. No ports, no new network; the comment of the `mail` network mentions Microsoft Graph,
  because the backend reaches the internet through it.
- Secrets: `MS_CLIENT_SECRET` and `MS_TOKEN_KEY` are `SecretStr`, only in Coolify and `.env`, never logged.
- Security: state is single-use and bound to the logged-in person (CSRF); PKCE S256; only read scopes
  `offline_access User.Read Mail.Read Calendars.Read`. Mail text goes to the agent only as subject, sender and a
  preview cut to 255 characters and is not stored.
- Product boundary: no check and no connect without a grant (ADR 0003, category 4).
- Several backend processes would check twice (ADR 0006); today there is one.
- Unverified until the test account is connected: exact Graph fields of the calendar delta (no `$select` there).

## Technical checks

- AC 1: `test_connect_without_grant_returns_403`, `test_watcher_without_grant_makes_no_graph_call`,
  `test_briefings_hide_sources_without_grant`.
- AC 2: `test_watcher_empty_delta_calls_no_agent`, `test_watcher_first_check_sets_baseline_without_cards`.
- AC 3: `test_watcher_new_mail_creates_one_card_and_none_on_next_check`, `test_watcher_agent_failure_keeps_delta_link`.
- AC 4: `test_watcher_invalid_grant_marks_reconnect_required_without_logging_token` (caplog).
- Flow: `test_connect_returns_authorize_url_with_pkce_and_state`, `test_callback_*` (success, wrong user, expired,
  reused, error from Microsoft), `test_disconnect_deletes_connection_and_briefings`, `TokenCipher` round trip.
- `make check-backend`, `make check-contracts` green; `make check-frontend` (openapi.json changed).

## Tasks

- [x] 1. `uv add cryptography`; settings and env files; compose variables and network comment
- [x] 2. `TokenCipher`, `MicrosoftOAuth`, `GraphClient` with `FakeMicrosoft` (tests first)
- [x] 3. `MicrosoftConnections` and the four `/api/microsoft` endpoints (tests first)
- [x] 4. Typed `AgentClient.briefings`, contract test updated
- [x] 5. `BriefingWatcher` and `GET /api/briefings` (tests first, AC 1–4)
- [x] 6. Wire up in `main.py` (start/stop with the app); `openapi.json`; `backend/AGENTS.md`
- [x] 7. All checks green; move this spec to `changes/archive/`
- [ ] 8. Review (`code-reviewer`) and second person

## Open questions

- None. Decided with the author: interval 5 minutes by default, set with `BRIEFING_INTERVAL_MINUTES`.
