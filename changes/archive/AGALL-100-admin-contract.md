# AGALL-100: Contract for admin role, per-source grants and audit log

Ref: AGALL-100, part of AGALL-98 (goal, scope and acceptance criteria live in Jira; do not copy them here)
Target branch: `feature/developer-login`

## Goal

Fix the database tables and the frontend/backend API contract for the admin role, per-person grants for work data
sources and the audit log, so AGALL-101 (backend) and AGALL-102 (frontend) can start in parallel.

## Affected services and files

- `backend/app/models.py`: `User.is_admin`, new `UserServiceGrant`, new `AdminAuditEntry`
- `backend/alembic/versions/0003_admin_grants_audit.py` (new)
- `backend/app/schemas.py`: `WorkDataServiceId`, `AuditAction`, admin schemas, `MeResponse.is_admin`, `ServiceInfo.granted`
- `backend/app/routers/admin.py` (new): route stubs only, so the endpoints appear in `openapi.json`
- `backend/app/main.py`: include the admin router; `GET /api/services` fills `granted`
- `backend/app/routers/me.py`: `build_me` fills `is_admin`
- `backend/openapi.json` (regenerated)
- `backend/tests/`: migration test, contract test for `WorkDataServiceId`, tests for the stubs
- `frontend/e2e/mockApi.js`, `frontend/e2e/contract.spec.js`: stubs and sample bodies
- `backend/AGENTS.md`: next migration number in the "Change the DB schema" example
- Agent: unchanged (it keeps getting only what the backend sends in `enabled_services`).

## Contract changes (before → after)

### Database (`models.py`, migration 0003)

| Table / column | Before | After |
|---|---|---|
| `users.is_admin` | – | `bool`, not null, default `false` |
| `user_service_grants` | – | `user_id` (FK users, `ON DELETE CASCADE`), `service_id` (`String(32)`), PK (`user_id`, `service_id`); `granted_by_id` (FK users, `ON DELETE SET NULL`, nullable); `granted_at` (`timestamptz`, default `now()`) |
| `admin_audit_log` | – | `id` (bigint PK); `actor_id` (FK users, `SET NULL`, nullable: `NULL` = admin command in the backend container); `target_user_id` (FK users, `SET NULL`, nullable); `action` (`String(32)`, `AuditAction`); `service_id` (`String(32)`, nullable, only for `service_grant`); `old_value`, `new_value` (`bool`); `created_at` (`timestamptz`, default `now()`); index on (`target_user_id`, `created_at`) |

- One grant row = "this person may use this work data source". No row = no access (default).
- `UserServiceGrant` has a `user` relationship like `UserService` (`lazy='selectin'`), plus a `User.granted_services`
  property returning the sorted service IDs.
- The audit log has no relationship on `User` (it is write-only from the app's point of view in this epic).

### `backend/app/schemas.py`

New aliases:

```python
WorkDataServiceId = Literal[
    "outlook", "calendar", "jira", "confluence"
]  # ADR 0003; must be a subset of ServiceId
AuditAction = Literal["service_grant", "admin_role"]
```

Changed models:

- `MeResponse`: + `is_admin: bool` (JSON `isAdmin`), so the frontend knows whether to show "Nutzerverwaltung".
- `ServiceInfo`: + `granted: bool` (JSON `granted`). `True` for public sources (`artificial_analysis`) and for work
  data sources the current user has a grant for, otherwise `False`.

New models:

```python
class AdminUserSummary(CamelModel):  # one row in "Nutzerverwaltung"
    id: uuid.UUID
    email: str
    name: str
    is_admin: bool
    granted_services: list[WorkDataServiceId]


class AdminUserUpdate(CamelModel):  # all fields optional, only set fields change
    is_admin: bool | None = None
    granted_services: list[WorkDataServiceId] | None = (
        None  # replaces the whole set, like MeUpdate.enabled_services
    )
```

After the AI review: both fields are `X | SkipJsonSchema[None]`, so `openapi.json` documents no `null`; an explicit
`null` is rejected with `422`, and `granted_services` is de-duplicated and sorted. The e2e mock answers `401` when
logged out and `403` on admin routes for a non-admin session (`mockApi(page, { isAdmin })`). Like the backend, the
mock answers `PATCH /api/admin/users/{user_id}` with `422` (FastAPI's `{detail: [...]}` shape) for an explicit `null` or
a source that is not work data, and `GET /api/services` returns sample items so `granted` is checked against the contract.

New endpoints (router `routers/admin.py`, prefix `/api/admin`, tag `admin`):

| Method and path | Request | Response | In this ticket |
|---|---|---|---|
| `GET /api/admin/users` | – | `list[AdminUserSummary]` | stub: `CurrentUser`, answers `501` „Noch nicht verfügbar.“ |
| `PATCH /api/admin/users/{user_id}` | `AdminUserUpdate` | `AdminUserSummary` | stub: `CurrentUser`, answers `501` |

AGALL-101 replaces the stubs with the real logic (admin check → `403`, unknown user → `404`, one audit row per
changed value, admin command). There is no endpoint to read the audit log (out of scope in AGALL-98).

Changed endpoint:

- `GET /api/services` now takes `user: CurrentUser` (only the logged-in profile page calls it) and fills `granted`
  from `user_service_grants`. This is a read only; nothing is enforced yet.

### Counterparts to update

- `backend/openapi.json`: regenerate with `uv run python -m scripts.export_openapi`.
- `frontend/e2e/mockApi.js`: `ME.isAdmin = false`; `GET /api/admin/users` (logged in → `200` with one sample user,
  logged out → `401`); `PATCH /api/admin/users/{user_id}` (logged in → `200` with the updated sample, logged out → `401`).
- `frontend/e2e/contract.spec.js`: sample bodies for `PATCH /api/admin/users/{user_id}`.
- `agent/agent_service/schemas.py`: none.

## Migration and risk

- Migration `0003` adds `users.is_admin` with `server_default false` and creates both tables. It inserts **no**
  grants: people who have Jira or Confluence switched on today keep their `user_services` row but get no grant row.
  Until AGALL-101 the backend does not check grants, so nothing changes for them in the meantime.
- Downgrade drops both tables and the column. Grants and the audit log are lost on downgrade; that is acceptable
  on a feature branch and documented in the migration docstring.
- Nobody is admin after the migration. The admin command (AGALL-101) creates the first one.
- Security: the stub endpoints require login and do nothing; `GET /api/services` now requires login (before: public,
  but it only listed labels and availability).
- Rollout: everything lands on `feature/developer-login`; that branch goes to `dev` only after AGALL-101 and AGALL-102.

## Technical checks

- `tests/test_migrations.py::test_upgrade_with_jira_enabled_creates_no_grants` (AC 1): on the test DB, upgrade to
  `0002`, insert a user with `jira` in `user_services`, upgrade to head, assert `user_service_grants` is empty and
  `users.is_admin` is `false`.
- `tests/test_migrations.py::test_downgrade_one_step_succeeds` (AC 2): upgrade to head, `downgrade -1`, assert the
  new tables and column are gone. The test drops its schema (incl. `alembic_version`) before and after itself.
- `tests/contracts/test_contract_ids.py::test_work_data_service_ids_are_a_subset_of_service_ids`.
- `tests/test_admin.py`: both stubs answer `401` without login and `501` with login.
- `tests/test_auth.py` / new test: `GET /api/me` returns `isAdmin: false`; `GET /api/services` returns `granted`
  (`true` only for `artificial_analysis` without grants, `true` for `jira` after inserting a grant row) and `401`
  without login.
- `make check-contracts` (AC 3), `make check-backend`, `make check-frontend` green; `alembic check` passes.

## Tasks

- [x] Write the failing tests above
- [x] `models.py` + migration `0003` (autogenerate, review by hand)
- [x] `schemas.py`, `routers/admin.py` stubs, `main.py`, `me.py`
- [x] Regenerate `openapi.json`
- [x] `mockApi.js` + `contract.spec.js`
- [x] `backend/AGENTS.md`: migration example number
- [x] All checks green; move this spec to `changes/archive/`; PR into `feature/developer-login`

## Open questions

- Should revoking a grant also switch the source off in `user_services`? Proposal: yes, decided and built in AGALL-101.
- May an admin remove their own admin role, or the last admin's? Proposal: no (`409`), decided in AGALL-101.
- How long is the audit log kept? Proposal from AGALL-98: indefinitely until there is a rule.
