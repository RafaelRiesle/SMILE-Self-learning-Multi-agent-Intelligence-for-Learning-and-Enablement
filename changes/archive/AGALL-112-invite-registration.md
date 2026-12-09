
# AGALL-112: Registration only through an invitation link

Ref: AGALL-112, part of AGALL-107, needs AGALL-109, AGALL-110 and AGALL-111 (goal, scope and acceptance criteria live in Jira; do not copy them here)
Target branch: `dev`

## Goal

Let invited people create their account from the link in the invitation mail and close open registration.

## Affected services and files

- `backend/app/invitations.py`: new `InvitationRedemption` (check a token, create the account from it)
- `backend/app/routers/auth.py`: `POST /invitations/check` and `/invitations/accept` replace the 501 stubs;
  `POST /register` is removed
- `backend/app/schemas.py`: `RegisterRequest` removed
- `backend/scripts/admin.py`: new command `invite <email>` (bootstrap of the first account)
- `backend/tests/conftest.py`: `register()` creates the account directly in the database and logs in
- `backend/openapi.json`, `frontend/e2e/mockApi.js`, `frontend/src/services/smileApi.js`,
  `frontend/src/context/SmileContext.jsx`, `frontend/src/routes.js`, `frontend/src/App.jsx`,
  `frontend/src/pages/Login/LoginPage.jsx`, new `frontend/src/pages/Invitation/InvitationPage.jsx`
- Unchanged: DB schema (no migration), `agent/`

## Contract changes (before → after)

- `POST /api/auth/register`: 201 → removed (404). Existing accounts are unchanged.
- `POST /api/auth/invitations/check` `{token}`: 501 → 200 `InvitationInfo {email, expiresAt}`
  - 404 `Dieser Einladungslink ist ungültig oder abgelaufen. Bitte frag nach einer neuen Einladung.`
    for unknown, used, revoked and expired tokens alike (no hint which one)
- `POST /api/auth/invitations/accept` `{token, name, password, privacyAccepted}`: 501 → 201 `MeResponse`,
  session cookie set, `accepted_at` set; the email comes from the invitation
  - 404 same text as check
  - 409 `Für diese Adresse gibt es schon ein Konto. Melde dich an.`
  - `privacyAccepted` stays optional here; AGALL-116 makes it required
- Frontend: route `/einladung`, token read from the URL fragment (`#<token>`) and removed from the address bar;
  login page loses „Konto erstellen“

## Migration and risk

- No migration. Accept locks the invitation row (`FOR UPDATE`), so one link creates at most one account.
- The token is compared by its SHA-256 hash only; it is never logged.
- Bootstrap: on an empty database `python -m scripts.admin invite <email>` sends the first invitation,
  then `make-admin` after the account exists.
- Rollout: deploy backend and frontend together (same compose deploy), otherwise the old frontend shows
  „Konto erstellen“ against a removed endpoint.

## Technical checks

- `tests/test_invitations.py`: valid token creates the account; used, revoked, expired, unknown token → error;
  second accept with the same token fails; existing account → error
- `tests/test_auth.py`: `/register` answers 404
- `tests/scripts/test_admin.py`: `invite` sends a mail
- `e2e/invitation.spec.js`: link → form with fixed email → logged in and onboarding; invalid link → hint;
  login page has no registration

## Tasks

- [ ] conftest helper without /register
- [ ] InvitationRedemption + tests
- [ ] Router + tests, /register removed
- [ ] Admin command invite
- [ ] openapi.json + mockApi
- [ ] Frontend + e2e
- [ ] Manual test with Mailpit

## Open questions

- none
