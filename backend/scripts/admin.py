"""Make a registered person admin, e.g. the first admin or an emergency admin. Recorded in admin_audit_log.

Run from `backend/` locally, or in the backend container (it has no uv; the venv is on PATH):

    uv run python -m scripts.admin make-admin <email>
    docker compose exec backend python -m scripts.admin make-admin <email>
"""

import argparse
import asyncio
import sys

from app.admin import UnknownUserError, UserAdministration
from app.db import make_engine, make_sessionmaker
from app.settings import Settings, get_settings


class AdminCommand:
    """Run admin changes against the database outside the API; the audit row has no actor (actor_id NULL)."""

    def __init__(self, settings: Settings) -> None:
        """Keep the settings that name the database."""
        self._settings = settings

    async def make_admin(self, email: str) -> bool:
        """Give `email` the admin role and commit; return False if it already had it."""
        engine = make_engine(self._settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                changed = await UserAdministration(db).make_admin(email)
                await db.commit()
                return changed
        finally:
            await engine.dispose()


def main(argv: list[str] | None = None, settings: Settings | None = None) -> int:
    """Parse the command line, run the command and return the process exit code."""
    parser = argparse.ArgumentParser(prog='python -m scripts.admin', description='Manage admins of smile.')
    commands = parser.add_subparsers(dest='command', required=True)
    make_admin = commands.add_parser('make-admin', help='give a registered person the admin role')
    make_admin.add_argument('email', help='email address the person registered with')
    args = parser.parse_args(argv)

    email = args.email.strip().lower()
    try:
        changed = asyncio.run(AdminCommand(settings or get_settings()).make_admin(email))
    except UnknownUserError:
        print(f'No account with the email {email}. Register first, then run this command again.', file=sys.stderr)
        return 1
    print(f'{email} is now an admin.' if changed else f'{email} is already an admin. Nothing changed.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
