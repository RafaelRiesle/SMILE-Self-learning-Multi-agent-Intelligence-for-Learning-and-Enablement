"""Reset the schema of the local test database so `alembic upgrade head` always starts from an empty schema.

`make check-backend` runs this before alembic. Without it, tables that `tests/conftest.py` built with
`create_all` collide with migrations ("relation already exists"). Run from `backend/`:

    SMILE_TEST_DATABASE_URL=... uv run python -m scripts.reset_test_db
"""

import asyncio
import os
import sys

from sqlalchemy import URL, make_url, text
from sqlalchemy.exc import ArgumentError

from app.db import make_engine

ALLOWED_HOSTS = frozenset({'localhost', '127.0.0.1'})
TEST_SUFFIX = '_test'


class UnsafeDatabaseError(Exception):
    """Signal that a URL does not point to a local test database, so nothing may be deleted."""


class SchemaResetter:
    """Drop and recreate the public schema of a local test database."""

    def __init__(self, url: str) -> None:
        """Parse the database URL; raises ArgumentError if it is not a valid SQLAlchemy URL."""
        self._url: URL = make_url(url)

    def check_safe(self) -> None:
        """Raise UnsafeDatabaseError unless the URL is a local database ending in _test without query options."""
        # Messages never contain parsed URL parts: a password with '@' or '/' would leak into host or database.
        if self._url.query:
            raise UnsafeDatabaseError('the URL has query options (e.g. ?host=), which could point to another server')
        if self._url.host not in ALLOWED_HOSTS:
            raise UnsafeDatabaseError('the host is not localhost or 127.0.0.1')
        if not (self._url.database or '').endswith(TEST_SUFFIX):
            raise UnsafeDatabaseError(f'the database name does not end in "{TEST_SUFFIX}"')

    async def reset(self) -> None:
        """Drop the public schema with everything in it and create it again, empty."""
        self.check_safe()
        engine = make_engine(self._url.render_as_string(hide_password=False))
        try:
            async with engine.begin() as conn:
                await conn.execute(text('DROP SCHEMA IF EXISTS public CASCADE'))
                await conn.execute(text('CREATE SCHEMA public'))
        finally:
            await engine.dispose()


def main() -> int:
    """Reset the schema of the database in SMILE_TEST_DATABASE_URL; return the process exit code."""
    url = os.environ.get('SMILE_TEST_DATABASE_URL')
    if not url:
        print('SMILE_TEST_DATABASE_URL is not set. Run this via make check-backend.', file=sys.stderr)
        return 1
    try:
        resetter = SchemaResetter(url)
        resetter.check_safe()
    except (ArgumentError, ValueError):  # ValueError: e.g. a port that is not a number
        print('SMILE_TEST_DATABASE_URL is not a valid database URL. Nothing was deleted.', file=sys.stderr)
        return 1
    except UnsafeDatabaseError as exc:
        print(
            f'Refusing to reset the test schema: {exc}. Nothing was deleted. '
            'SMILE_TEST_DATABASE_URL must point to a database ending in _test on localhost or 127.0.0.1, '
            'without query options; a password with URL characters (@ / : # ?) must be percent-encoded.',
            file=sys.stderr,
        )
        return 1
    asyncio.run(resetter.reset())
    print('Reset schema public of the local test database.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
