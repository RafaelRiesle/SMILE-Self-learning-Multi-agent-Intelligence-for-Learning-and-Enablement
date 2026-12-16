
# AGALL-111: Admins invite people by email

Ref: AGALL-111, part of AGALL-107, needs AGALL-109, AGALL-110 and AGALL-117 (goal, scope and acceptance criteria live in Jira; do not copy them here)
Target branch: `dev`

## Goal

Replace the 501 stubs in `routers/invitations.py` with real logic and give admins a form and a list in
Profil → Nutzerverwaltung.

## Affected services and files

- `backend/app/invitations.py` (new): `InvitationService` (create, list, resend, revoke)
- `backend/app/routers/invitations.py`: stubs → calls to `InvitationService`, documented 400/404/409/503
- `backend/app/security.py`: `_hash_token` → public `hash_token` (shared by sessions and invitations)
- `backend/tests/test_invitations.py` (new), `backend/tests/routers/test_invitations.py` (501 tests → real behavior)
- `backend/openapi.json`, `frontend/e2e/mockApi.js`, `frontend/src/services/smileApi.js`,
  `frontend/src/pages/Profile/UserManagement.jsx` (+ `.module.css`), new e2e test
- Unchanged: DB schema (no migration), `agent/`

## Contract changes (before → after)

- `POST /api/admin/invitations`: 501 → 201 `InvitationSummary`
  - 400 `Diese Adresse liegt nicht in einer erlaubten Domain.` (domain not in INVITE_DOMAINS)
  - 409 `Für diese Adresse gibt es schon ein Konto.`
  - 409 `Für diese Adresse gibt es schon eine offene Einladung. Du kannst sie erneut senden.`
  - 503 mail failed (MAIL_FAILED); nothing is stored
- `GET /api/admin/invitations`: 501 → 200, all invitations neither accepted nor revoked (expired ones too, so the
  admin can resend them), newest first
- `POST /api/admin/invitations/{id}/resend`: 501 → 200; new token and new 7-day expiry on the same row, the old
  link stops working; 404 `Einladung nicht gefunden.` if unknown, accepted or revoked; 503 → old link stays valid
- `DELETE /api/admin/invitations/{id}`: 501 → 204, sets `revoked_at`; 404 as above
- Link in the mail: `{PUBLIC_URL}/einladung#<token>`. The token sits in the fragment, so it never reaches
  server or proxy logs. AGALL-112 builds this page and must use the same path.

## Migration and risk

- No migration. Only the SHA-256 hash of the token is stored; the token appears only in the mail.
- Order per request: write rows, flush, send mail, then commit. If the mail fails, the request rolls back.
- Audit rows as in AGALL-117: sent False→True, resent True→True, revoked True→False, `target_user_id` NULL.
- Known gap: two admins inviting the same address in the same millisecond could create two open invitations
  (no unique index). Accepted for now; both links lead to the same email.

## Technical checks

- `tests/test_invitations.py`: domain check, existing account, open invitation, token hashed, resend invalidates
  the old hash, revoke, audit rows, mail failure stores nothing
- `tests/routers/test_invitations.py`: 401/403 stay, status codes and German texts
- Frontend: `contract.spec.js` (mocks match openapi.json), new e2e test for invite, resend and revoke

## Tasks

- [ ] Service + tests
- [ ] Router + tests
- [ ] openapi.json + mockApi
- [ ] Frontend + e2e
- [ ] Manual test with Mailpit

## Open questions

- Initial values for INVITE_DOMAINS in Coolify (still open from the Epic)
