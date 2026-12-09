
# AGALL-117: Contract for recording invitations in the audit log

Ref: AGALL-117, part of AGALL-107, blocks AGALL-111 (goal, scope and acceptance criteria live in Jira; do not copy them here)
Target branch: `dev`

## Goal

Let `admin_audit_log` record sent, resent and revoked invitations, so AGALL-111 can write one audit row per
invitation action without touching `schemas.py`, `models.py` or the database schema itself.

## Affected services and files

- `backend/app/schemas.py`: `AuditAction` gets three values
- `backend/app/models.py`: `AdminAuditEntry.invitation_id` (new column), docstring
- `backend/alembic/versions/0005_audit_invitations.py` (new)
- `backend/tests/test_migrations.py`: upgrade and downgrade tests for 0005
- `backend/AGENTS.md`: next migration number in the "Change the DB schema" example (`0004` → `0005`)
- Unchanged: `backend/openapi.json` (no endpoint exposes the audit log or `AuditAction`), `frontend/`,
  `e2e/mockApi.js`, `agent/`.

## Contract changes (before → after)

### `backend/app/schemas.py`

```python
# before
AuditAction = Literal["service_grant", "admin_role", "account_deleted"]
# after
AuditAction = Literal[
    "service_grant",
    "admin_role",
    "account_deleted",
    "invitation_sent",
    "invitation_resent",
    "invitation_revoked",
]
```

The comment above the alias explains the values:

| Action                 | `target_user_id`        | `invitation_id` | `old_value` → `new_value` |
| ---------------------- | ------------------------- | ----------------- | ------------------------------ |
| `invitation_sent`    | `NULL` (no account yet) | the invitation    | `False` → `True`          |
| `invitation_resent`  | `NULL`                  | the invitation    | `True` → `True`           |
| `invitation_revoked` | `NULL`                  | the invitation    | `True` → `False`          |

`actor_id` is the admin who acted, as for the existing actions.

### Database (`models.py`, migration 0005)

| Table / column                    | Before | After                                                                                                   |
| --------------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| `admin_audit_log.invitation_id` | –     | `uuid`, nullable, FK `invitations.id` `ON DELETE SET NULL`; only set for `invitation_*` actions |

- No index: nothing reads the audit log per invitation yet (no read endpoint in AGALL-107).
- No email column: the email is in the invitation row. If an invitation row is ever deleted, the audit row stays
  with `invitation_id = NULL` (same rule as for deleted users).
- `AdminAuditEntry` docstring: "Record one change to a person's grants, admin role or account, or one invitation
  action, kept even if the people or invitations involved are deleted."

### Counterparts to update

- `tests/contracts/test_contract_ids.py`: `IdMapping('AuditAction', ())` stays backend-only; no change.
- `backend/openapi.json`: regenerate and confirm it is unchanged (`make check-contracts`).

## Migration and risk

- `0005` only adds one nullable column with a foreign key; existing rows get `NULL` and keep all values. No data
  migration, no lock beyond a short `ALTER TABLE` on a small table.
- Downgrade drops the column. Rows with an `invitation_*` action stay but lose their link; `action` is a plain
  `String(32)`, so the older code can still read them. Documented in the migration docstring.
- No security change: nothing new is exposed through the API.
- Rollout: merge into `dev` before AGALL-111 starts; Coolify's `migrate` service runs `0005` on deploy.

## Technical checks

- `tests/test_migrations.py::test_upgrade_to_0005_keeps_existing_audit_rows` (AC 1): upgrade to `0004`, insert a
  user and an `admin_role` audit row, upgrade to head, assert the row is unchanged and `invitation_id` is `NULL`.
- `tests/test_migrations.py::test_downgrade_from_0005_removes_invitation_id` (AC 2): upgrade to head, `downgrade -1`,
  assert the column is gone.
- `tests/test_migrations.py::test_deleting_invitation_keeps_audit_row` (AC 3): at head, insert an invitation and an
  `invitation_sent` row pointing to it, delete the invitation, assert the audit row still exists with
  `invitation_id` `NULL`.
- `uv run alembic check` passes (models and migrations match).
- `make check-contracts` and `make check-backend` green (AC 4).

## Tasks

- [ ] Write the failing tests above
- [ ] `schemas.py`: extend `AuditAction` and its comment
- [ ] `models.py`: `AdminAuditEntry.invitation_id` + docstring
- [ ] Migration `0005` (`uv run alembic revision --autogenerate --rev-id 0005 -m "audit invitations"`, review by hand,
  docstring on upgrade/downgrade like `0004`)
- [ ] `backend/AGENTS.md`: migration example number
- [ ] Regenerate `openapi.json` and confirm no diff
- [ ] All checks green; move this spec to `changes/archive/`; PR into `dev` (needs approval by a second person)

## Open questions

- None. `invitation_resent` is its own action (instead of a second `invitation_sent`) so the log shows when an old
  link was replaced.
