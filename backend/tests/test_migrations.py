"""Migrations on a real PostgreSQL: existing data survives each upgrade, and one downgrade step works."""

import asyncio
import os
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path

import pytest
from sqlalchemy import text

from app.db import make_engine
from scripts.reset_test_db import SchemaResetter

from .conftest import TEST_DB_URL

BACKEND_DIR = Path(__file__).resolve().parent.parent


class MigrationRunner:
    """Run alembic in a subprocess against the test database, so env.py reads the test URL and not .env."""

    def __init__(self, url: str) -> None:
        """Keep the database URL alembic migrates."""
        self._url = url

    def run(self, *args: str) -> None:
        """Run `alembic <args>` and fail the test with alembic's output if it exits non-zero."""
        env = {**os.environ, 'SMILE_DATABASE_URL': self._url}
        result = subprocess.run(
            [sys.executable, '-m', 'alembic', *args], cwd=BACKEND_DIR, env=env, capture_output=True, text=True
        )
        assert result.returncode == 0, f'alembic {" ".join(args)} failed:\n{result.stdout}\n{result.stderr}'


def execute(sql: str) -> list[tuple]:
    """Run one SQL statement on the test database and return its rows (empty for statements without rows)."""

    async def run() -> list[tuple]:
        engine = make_engine(TEST_DB_URL)
        try:
            async with engine.begin() as conn:
                result = await conn.execute(text(sql))
                return [tuple(row) for row in result] if result.returns_rows else []
        finally:
            await engine.dispose()

    return asyncio.run(run())


def table_exists(name: str) -> bool:
    """Return whether a table called `name` exists in the public schema."""
    return execute(f"SELECT to_regclass('public.{name}') IS NOT NULL")[0][0]


@pytest.fixture
def migrations() -> Iterator[MigrationRunner]:
    """Give each test an empty schema and leave an empty one behind for the tests that use create_all."""
    resetter = SchemaResetter(TEST_DB_URL)
    asyncio.run(resetter.reset())
    yield MigrationRunner(TEST_DB_URL)
    asyncio.run(resetter.reset())


def test_upgrade_with_jira_enabled_creates_no_grants(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0002')
    execute(
        'INSERT INTO users (id, email, password_hash, name) '
        "VALUES ('00000000-0000-0000-0000-000000000001', 'alex@example.com', 'x', 'Alex')"
    )
    execute("INSERT INTO user_services (user_id, service_id) VALUES ('00000000-0000-0000-0000-000000000001', 'jira')")

    migrations.run('upgrade', '0003')

    assert execute('SELECT count(*) FROM user_service_grants') == [(0,)]
    assert execute('SELECT is_admin FROM users') == [(False,)]
    assert execute('SELECT service_id FROM user_services') == [('jira',)]


def test_downgrade_one_step_succeeds(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0003')

    migrations.run('downgrade', '-1')

    assert not table_exists('user_service_grants')
    assert not table_exists('admin_audit_log')
    columns = execute("SELECT column_name FROM information_schema.columns WHERE table_name = 'users'")
    assert ('is_admin',) not in columns


def test_upgrade_to_0004_keeps_existing_accounts(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0003')
    execute(
        'INSERT INTO users (id, email, password_hash, name) '
        "VALUES ('00000000-0000-0000-0000-000000000001', 'alex@example.com', 'x', 'Alex')"
    )

    migrations.run('upgrade', '0004')

    # Same email and password hash, so the person can still log in; the new column stays empty.
    assert execute('SELECT email, password_hash, privacy_accepted_at FROM users') == [('alex@example.com', 'x', None)]
    assert execute('SELECT count(*) FROM invitations') == [(0,)]
    assert execute('SELECT count(*) FROM password_reset_tokens') == [(0,)]


def test_downgrade_from_0004_removes_new_tables(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0004')

    migrations.run('downgrade', '-1')

    assert not table_exists('invitations')
    assert not table_exists('password_reset_tokens')
    columns = execute("SELECT column_name FROM information_schema.columns WHERE table_name = 'users'")
    assert ('privacy_accepted_at',) not in columns
    assert table_exists('admin_audit_log')  # 0003 is untouched


ALEX = '00000000-0000-0000-0000-000000000001'
INVITATION = '00000000-0000-0000-0000-000000000010'


def test_upgrade_to_0005_keeps_existing_audit_rows(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0004')
    execute(f"INSERT INTO users (id, email, password_hash, name) VALUES ('{ALEX}', 'alex@example.com', 'x', 'Alex')")
    execute(
        'INSERT INTO admin_audit_log (actor_id, target_user_id, action, old_value, new_value) '
        f"VALUES (NULL, '{ALEX}', 'admin_role', false, true)"
    )

    migrations.run('upgrade', '0005')

    rows = execute(
        'SELECT actor_id, target_user_id::text, action, old_value, new_value, invitation_id FROM admin_audit_log'
    )
    assert rows == [(None, ALEX, 'admin_role', False, True, None)]


def test_downgrade_from_0005_removes_invitation_id(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0005')

    migrations.run('downgrade', '-1')

    columns = execute("SELECT column_name FROM information_schema.columns WHERE table_name = 'admin_audit_log'")
    assert ('invitation_id',) not in columns
    assert table_exists('invitations')  # 0004 is untouched


def test_deleting_invitation_keeps_audit_row(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0005')
    execute(
        'INSERT INTO invitations (id, email, token_hash, expires_at) '
        f"VALUES ('{INVITATION}', 'neu@example.com', '{'a' * 64}', now() + interval '7 days')"
    )
    execute(
        'INSERT INTO admin_audit_log (action, old_value, new_value, invitation_id) '
        f"VALUES ('invitation_sent', false, true, '{INVITATION}')"
    )

    execute(f"DELETE FROM invitations WHERE id = '{INVITATION}'")

    assert execute('SELECT action, invitation_id FROM admin_audit_log') == [('invitation_sent', None)]


def test_upgrade_to_0006_keeps_existing_accounts(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0005')
    execute(f"INSERT INTO users (id, email, password_hash, name) VALUES ('{ALEX}', 'alex@example.com', 'x', 'Alex')")

    migrations.run('upgrade', '0006')

    assert execute('SELECT email, password_hash FROM users') == [('alex@example.com', 'x')]
    assert execute('SELECT count(*) FROM notifications') == [(0,)]


def test_deleting_account_deletes_its_notifications(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0006')
    execute(f"INSERT INTO users (id, email, password_hash, name) VALUES ('{ALEX}', 'alex@example.com', 'x', 'Alex')")
    execute(
        'INSERT INTO notifications (id, user_id, kind, period_start, items, sources) '
        f"VALUES (gen_random_uuid(), '{ALEX}', 'weekly_update', '2026-12-14', '[]', ARRAY['Artificial Analysis'])"
    )

    execute(f"DELETE FROM users WHERE id = '{ALEX}'")

    assert execute('SELECT count(*) FROM notifications') == [(0,)]


def test_downgrade_from_0006_removes_notifications(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0006')

    migrations.run('downgrade', '-1')

    assert not table_exists('notifications')
    assert execute("SELECT to_regclass('public.ix_notifications_user_created') IS NULL") == [(True,)]
    columns = execute("SELECT column_name FROM information_schema.columns WHERE table_name = 'admin_audit_log'")
    assert ('invitation_id',) in columns  # 0005 is untouched


def test_upgrade_to_0007_creates_empty_briefing_tables(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0006')
    execute(f"INSERT INTO users (id, email, password_hash, name) VALUES ('{ALEX}', 'alex@example.com', 'x', 'Alex')")

    migrations.run('upgrade', '0007')

    for table in ('microsoft_connections', 'microsoft_oauth_states', 'work_briefings'):
        assert execute(f'SELECT count(*) FROM {table}') == [(0,)]
    assert execute('SELECT email FROM users') == [('alex@example.com',)]


def test_downgrade_from_0007_removes_briefing_tables(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0007')

    migrations.run('downgrade', '-1')

    for table in ('microsoft_connections', 'microsoft_oauth_states', 'work_briefings'):
        assert not table_exists(table)
    assert table_exists('notifications')  # 0006 is untouched


def test_same_graph_item_twice_rejected(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0007')
    execute(f"INSERT INTO users (id, email, password_hash, name) VALUES ('{ALEX}', 'alex@example.com', 'x', 'Alex')")
    insert_briefing = (
        'INSERT INTO work_briefings (id, user_id, source, graph_item_id, title, summary, recommendation) '
        f"VALUES (gen_random_uuid(), '{ALEX}', 'outlook', 'AAMk1', 'Angebot', 'Kim fragt.', 'Entwurf.')"
    )
    execute(insert_briefing)

    with pytest.raises(Exception, match='uq_work_briefings_user_source_item'):
        execute(insert_briefing)


def test_deleting_user_removes_connection_and_briefings(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0007')
    execute(f"INSERT INTO users (id, email, password_hash, name) VALUES ('{ALEX}', 'alex@example.com', 'x', 'Alex')")
    execute(
        'INSERT INTO microsoft_connections (user_id, refresh_token_encrypted, state) '
        f"VALUES ('{ALEX}', 'encrypted', 'connected')"
    )
    execute(
        'INSERT INTO work_briefings (id, user_id, source, graph_item_id, title, summary, recommendation) '
        f"VALUES (gen_random_uuid(), '{ALEX}', 'calendar', 'AAMk2', 'Kick-off', 'Termin.', 'Agenda.')"
    )

    execute(f"DELETE FROM users WHERE id = '{ALEX}'")

    assert execute('SELECT count(*) FROM microsoft_connections') == [(0,)]
    assert execute('SELECT count(*) FROM work_briefings') == [(0,)]


def test_upgrade_to_0008_keeps_accounts_without_ai_experience(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0007')
    execute(f"INSERT INTO users (id, email, password_hash, name) VALUES ('{ALEX}', 'alex@example.com', 'x', 'Alex')")

    migrations.run('upgrade', '0008')

    assert execute('SELECT email, ai_experience FROM users') == [('alex@example.com', None)]


def test_downgrade_from_0008_removes_ai_experience(migrations: MigrationRunner) -> None:
    migrations.run('upgrade', '0008')

    migrations.run('downgrade', '-1')

    columns = execute("SELECT column_name FROM information_schema.columns WHERE table_name = 'users'")
    assert ('ai_experience',) not in columns
    assert table_exists('work_briefings')  # 0007 is untouched
