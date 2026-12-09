# AGALL-113: Reset a forgotten password by mail

Ref: AGALL-113, part of AGALL-107, needs AGALL-109 and AGALL-110 (goal, scope and acceptance criteria live in Jira; do not copy them here)
Target branch: `dev`

## Goal

Let people who forgot their password set a new one through a single-use link sent by mail.

## Affected services and files

- `backend/app/password_reset.py` (new): `PasswordReset` requests a link and sets the new password
- `backend/app/routers/auth.py`: `POST /password-reset` and `/password-reset/confirm` replace the 501 stubs
- `backend/app/security.py`: `LoginRateLimiter.hit()`; `delete_all_sessions()`
- `backend/app/main.py`: second limiter `reset_limiter` (3 requests per email and hour)
- `backend/openapi.json`, `frontend/e2e/mockApi.js`, `frontend/src/services/smileApi.js`, `frontend/src/routes.js`,
  `frontend/src/App.jsx`, `frontend/src/pages/Login/LoginPage.jsx`,
  new `frontend/src/pages/PasswordReset/ForgotPasswordPage.jsx` and `ResetPasswordPage.jsx`
- Unchanged: DB schema (table `password_reset_tokens` exists since migration 0004), `agent/`

## Contract changes (before → after)

- `POST /api/auth/password-reset` `{email}`: 501 → 202 with no body, for known and unknown emails alike
  - a known email gets a mail with `{PUBLIC_URL}/passwort-zuruecksetzen#<token>`, valid 1 hour, single use;
    older unused links of the same account stop working
  - 429 `Zu viele Anfragen. Bitte versuch es später noch einmal.` after 3 requests per email within one hour,
    counted for unknown emails too
  - a failed mail is logged and still answers 202 (otherwise the answer would reveal that the account exists);
    no token is stored then
- `POST /api/auth/password-reset/confirm` `{token, password}`: 501 → 204
  - sets the new password, marks the token used, ends every session of the account; the caller is not logged in
  - 404 `Dieser Link zum Zurücksetzen ist ungültig oder abgelaufen. Bitte fordere einen neuen an.`
    for unknown, used and expired tokens alike
- Frontend: login page links to `/passwort-vergessen`; `/passwort-zuruecksetzen` reads the token from the URL
  fragment and removes it from the address bar; after success it goes to `/login` with a confirmation

## Migration and risk

- No migration. Confirm locks the token row (`FOR UPDATE`), so one link sets the password at most once.
- Tokens are stored as SHA-256 hashes only and never logged.
- The rate limit lives in process memory like the login limit: it resets on restart and counts per backend
  process. Enough for one backend container.

## Technical checks

- `tests/test_password_reset.py`: request for a known email stores a token and sends a mail; unknown email sends
  nothing; a new request invalidates the old link; confirm sets the password, marks the token used and ends all
  sessions; used, expired and unknown tokens fail
- `tests/test_auth.py`: 202 for known and unknown email with the same body; 429 after 3 requests; confirm 204,
  then login works with the new password only; confirm with an invalid token → 404
- `e2e/password-reset.spec.js`: login → "Passwort vergessen?" → confirmation; reset link → new password →
  login page with confirmation; invalid link → hint

## Tasks

- [X] PasswordReset + tests
- [X] Rate limit and session logout + tests
- [X] Router + tests
- [X] openapi.json + mockApi
- [X] Frontend + e2e
- [X] Manual test with Mailpit

## Open questions

- none
