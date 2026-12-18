# AGALL-141: Contract for notifications (table, schemas, endpoints)

Ref: AGALL-141, part of AGALL-140, blocks AGALL-142 and AGALL-143 (goal, scope and acceptance criteria live in Jira;
do not copy them here)
Target branch: `dev`

## Goal

Define the `notifications` table, its API schemas and three endpoints, so the backend (AGALL-142) can create weekly
updates and the frontend (AGALL-143) can show them in parallel.

## Affected services and files

- `backend/app/schemas.py`: new aliases and models (below)
- `backend/app/models.py`: new `Notification` model, docstring list of tables
- `backend/alembic/versions/0006_notifications.py` (new)
- `backend/app/routers/notifications.py` (new) and `backend/app/main.py` (include the router, endpoint list)
- `backend/openapi.json` (regenerated)
- `backend/tests/routers/test_notifications.py` (new), `backend/tests/test_migrations.py` (0006 tests)
- `backend/AGENTS.md`: next migration number in the "Change the DB schema" example (`0004` → `0007`)
- `frontend/e2e/mockApi.js`: three routes and a sample `NOTIFICATIONS`
- Unchanged: `agent/` (no agent contract change), `docker-compose*.yaml`, `frontend/src/`.

## Contract changes (before → after)

### `backend/app/schemas.py` (new)

```python
NotificationKind = Literal['weekly_update']

class NotificationItem(CamelModel):
    text: str = Field(max_length=300)
    why: str | None = Field(default=None, max_length=500)   # only with detail level 'reasoned'

class NotificationOut(CamelModel):
    id: uuid.UUID
    kind: NotificationKind
    period_start: date            # Monday of the week the update belongs to
    items: list[NotificationItem]
    sources: list[str]            # display names, e.g. 'Artificial Analysis'
    created_at: datetime
    read: bool                    # read_at is not NULL

class NotificationList(CamelModel):
    unread_count: int
    notifications: list[NotificationOut]   # newest first, at most 20
```

No `title` in the API: the German title per `kind` ("Dein Wochen-Update") is UI text and lives in the frontend.
`NotificationKind` is backend-only for now (the frontend reads it from the response, no `src/data` list), so
`tests/contracts/test_contract_ids.py` gets `IdMapping('NotificationKind', ())` like `AuditAction`.

### Endpoints (all take `user: CurrentUser`, only the current user's rows)

| Method and path                         | Answer                                                             |
| --------------------------------------- | ------------------------------------------------------------------ |
| `GET /api/notifications`                | `200 NotificationList`                                             |
| `POST /api/notifications/{id}/read`     | `204`; `404 „Benachrichtigung nicht gefunden.“` for unknown or foreign ids |
| `POST /api/notifications/read-all`      | `204`                                                              |

In this ticket the endpoints already read and update the table for real (a few lines each). Creating notifications is
AGALL-142: until then the list is always empty in production.

### Database (`models.py`, migration 0006)

| Column         | Type                                                       |
| -------------- | ---------------------------------------------------------- |
| `id`           | `uuid` PK                                                  |
| `user_id`      | `uuid` FK `users.id` `ON DELETE CASCADE`, not null         |
| `kind`         | `String(32)`, not null                                     |
| `period_start` | `date`, not null                                           |
| `items`        | `JSONB`, not null (list of `{text, why}`)                  |
| `sources`      | `ARRAY(String(64))`, not null                              |
| `created_at`   | `timestamptz`, `server_default now()`                      |
| `read_at`      | `timestamptz`, nullable                                    |

- Unique constraint `uq_notifications_user_kind_period (user_id, kind, period_start)`: at most one weekly update per
  person and week, also if two requests race in AGALL-142.
- Index `ix_notifications_user_created (user_id, created_at)` for the list query.

### Counterparts to update

- `frontend/e2e/mockApi.js`: `GET /api/notifications` → `{ unreadCount: 0, notifications: [] }` by default;
  `session.notifications` lets a test set an unread update; `POST …/{notification_id}/read` and `…/read-all` → 204.
  `e2e/contract.spec.js` checks them against `openapi.json`.

## Migration and risk

- `0006` only creates a new table; no existing data is touched. Downgrade drops the table and with it every stored
  notification (acceptable: they are regenerated weekly; noted in the migration docstring).
- Account deletion: covered by `ON DELETE CASCADE`; `account_deletion.py` needs no change.
- Security: every query filters by `user.id`; a foreign id answers 404, not 403, so ids leak nothing.
- Rollout: merge into `dev` before AGALL-142/143 start; Coolify's `migrate` service runs `0006` on deploy.
- Ask first: new DB migration, approved together with the tickets on 2026-12-18.

## Technical checks

- `tests/test_migrations.py::test_upgrade_to_0006_keeps_existing_accounts` and
  `test_downgrade_from_0006_removes_notifications` (AC 1).
- `tests/contracts/test_openapi_export.py` (openapi.json up to date, AC 2), `e2e/contract.spec.js` (AC 3).
- `tests/routers/test_notifications.py`: `test_list_without_notifications_returns_empty`,
  `test_list_returns_only_own_notifications_newest_first`, `test_mark_read_sets_read_and_lowers_unread_count`,
  `test_mark_read_foreign_notification_returns_404`, `test_read_all_marks_every_own_notification`,
  `test_routes_require_login`, `test_deleting_account_deletes_notifications` (AC 4).

## Tasks

- [ ] Tests first: router tests and migration tests (red)
- [ ] `schemas.py`, `models.py`, migration `0006` (`alembic upgrade head`, `alembic check`)
- [ ] `routers/notifications.py`, include in `create_app`, endpoint list in `main.py`
- [ ] `scripts.export_openapi`, `test_contract_ids.py`, `mockApi.js`
- [ ] `backend/AGENTS.md` migration example
- [ ] `make check-backend`, `make check-frontend`, `make check-contracts`
- [ ] Move this spec to `changes/archive/` in the same PR

## Open questions

- none
