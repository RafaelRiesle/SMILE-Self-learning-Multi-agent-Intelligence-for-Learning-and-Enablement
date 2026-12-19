# AGALL-157: Contract for admins deleting accounts

Ref: AGALL-157, part of AGALL-107, blocks AGALL-158 (backend) and AGALL-159 (frontend) (goal, scope and acceptance
criteria live in Jira; do not copy them here)
Target branch: `dev`

## Goal

Fix the endpoint, OpenAPI entry, mock and audit action for an admin deleting another person's account, so AGALL-158
and AGALL-159 can run in parallel without touching the contract.

## Affected services and files

- `backend/app/schemas.py`: `AuditAction` gets `account_deleted_by_admin`, comment updated
- `backend/app/routers/admin.py`: route stub `DELETE /api/admin/users/{user_id}` (admin check, then `501`)
- `backend/openapi.json`: regenerated (`uv run python -m scripts.export_openapi`)
- `backend/tests/routers/test_admin.py`: stub tests
- `frontend/e2e/mockApi.js`: mock route with state, `GET /api/admin/users` honours deletions
- `frontend/e2e/contract.spec.js`: mock behaviour tests
- Unchanged: `backend/app/models.py` (`action` is a plain `String(32)`, no check constraint, no enum type), no Alembic
  migration, `agent/`, frontend UI.

## Contract changes (before → after)

### `DELETE /api/admin/users/{user_id}` (new)

| Status | When | Body |
| ------ | ---- | ---- |
| `204` | The person and all their data are deleted | none |
| `400` | `user_id` is the logged-in admin („Dein eigenes Konto löschst du unter „Konto“.“) | `{detail}` |
| `401` | Not logged in (as every protected route) | `{detail}` |
| `403` | Logged in without admin role („Nur für Admins.“, router-wide response) | `{detail}` |
| `404` | No person with this id („Person nicht gefunden.“) | `{detail}` |
| `409` | The person is the last admin („Es muss mindestens einen Admin geben.“) | `{detail}` |
| `422` | `user_id` is not a UUID (FastAPI) | validation error |

- No request body: deletion by an admin needs no password; the admin's session and role are the check.
- Deleting one's own account stays `POST /api/me/delete` with password, hence `400` here.
- `409` can only happen if the target is an admin and no other admin is left; with the `400` rule above it is a
  safeguard for races (the target is the only admin left after a parallel role change).
- Stub until AGALL-158: dependency `CurrentAdmin` (so `401`/`403` already work), then `501` „Noch nicht verfügbar.“
  like the AGALL-100 stubs. `501` is not documented in `openapi.json`, as before.

### `backend/app/schemas.py`

```python
# before
AuditAction = Literal[
    'service_grant', 'admin_role', 'account_deleted', 'invitation_sent', 'invitation_resent', 'invitation_revoked'
]
# after
AuditAction = Literal[
    'service_grant',
    'admin_role',
    'account_deleted',
    'account_deleted_by_admin',
    'invitation_sent',
    'invitation_resent',
    'invitation_revoked',
]
```

| Action | `actor_id` | `target_user_id` | `old_value` → `new_value` |
| ------ | ---------- | ---------------- | ------------------------------ |
| `account_deleted` (exists, self-deletion) | `NULL` | `NULL` | `True` → `False` |
| `account_deleted_by_admin` (new) | the admin | `NULL` (no reference to the deleted person) | `True` → `False` |

The row stores no email, name or id of the deleted person, like `account_deleted` (`app/account_deletion.py`).
`account_deleted_by_admin` has 24 characters and fits `String(32)`.

### `frontend/e2e/mockApi.js`

- New route `DELETE /api/admin/users/{user_id}` via `asAdmin`: own id (`ME.id`) → `400`, an id that is not
  `ADMIN_USER.id` or was already deleted → `404`, else remember the id in `session.deletedUsers` → `204`.
- `GET /api/admin/users` leaves out ids in `session.deletedUsers`.
- The mock has no second admin in its list, so it never answers `409`; AGALL-159 tests that with `page.route`.

### Counterparts to update

- `tests/contracts/test_contract_ids.py`: `AuditAction` stays backend-only; no change.
- AGALL-158 replaces the stub; AGALL-159 builds the UI against the mock.

## Migration and risk

- No migration: `admin_audit_log.action` is `String(32)` without a constraint (`0003_admin_grants_audit.py`).
- Security: the stub requires an admin session and does nothing. No data is deleted before AGALL-158.
- Rollout: merge into `dev` before AGALL-158 and AGALL-159 start.

## Technical checks

- `tests/routers/test_admin.py`: the new route joins `ROUTES`, so `test_admin_route_without_login_returns_401` and
  `test_admin_route_as_non_admin_returns_403` cover it (AC 3); `test_delete_user_stub_returns_501` as admin.
- `make check-contracts`: `openapi.json` matches the code and lists the documented answers (AC 1).
- `e2e/contract.spec.js`: the generic route check validates the new mock entry against `openapi.json`;
  `mock DELETE /api/admin/users removes the person from the list` (204, then missing in GET, second DELETE 404),
  own id `400`, non-admin `403` (AC 2, AC 3).

## Tasks

- [x] Write the failing backend and contract tests above
- [x] `schemas.py`: extend `AuditAction` and its comment
- [x] `routers/admin.py`: stub with documented responses
- [x] Regenerate `openapi.json`
- [x] `mockApi.js`: route and deletion state
- [x] All checks green (`make check-backend`, `make check-contracts`, frontend lint and contract tests); move this
  spec to `changes/archive/`
- [ ] Review and PR into `dev` (needs approval by a second person)

## Open questions

- None.
