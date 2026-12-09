"""Invite people and make them admin from the command line, e.g. the first admin. Recorded in admin_audit_log.

Without open registration (AGALL-112) the first account on an empty database starts with `invite`: the person
accepts the link in the mail, then `make-admin` gives them the admin role.

Run from `backend/` locally, or in the backend container (it has no uv; the venv is on PATH):

    uv run python -m scripts.admin invite <email>
    uv run python -m scripts.admin make-admin <email>
    docker compose exec backend python -m scripts.admin invite <email>
"""

import argparse
import asyncio
import sys
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from app.admin import UnknownUserError, UserAdministration
from app.db import make_engine, make_sessionmaker
from app.invitations import AccountExistsError, DomainNotAllowedError, InvitationService, OpenInvitationExistsError
from app.mail import Mailer, MailError, SmtpMailer
from app.settings import Settings, get_settings


class AdminCommand:
    """Run admin changes against the database outside the API; the audit row has no actor (actor_id NULL)."""

    def __init__(self, settings: Settings, mailer: Mailer | None = None) -> None:
        """Keep the settings that name the database and the mailer for invitations."""
        self._settings = settings
        self._mailer = mailer or SmtpMailer.from_settings(settings)

    async def make_admin(self, email: str) -> bool:
        """Give `email` the admin role and commit; return False if it already had it."""
        async with self._session() as db:
            changed = await UserAdministration(db).make_admin(email)
            await db.commit()
            return changed

    async def invite(self, email: str) -> bool:
        """Invite `email`, or send a new link if it already has an open invitation; return True if it was resent."""
        async with self._session() as db:
            service = InvitationService(db, self._mailer, self._settings)
            try:
                await service.create(email, actor_id=None)
                resent = False
            except OpenInvitationExistsError:
                [invitation] = [i for i in await service.list_open() if i.email == email]
                await service.resend(invitation.id, actor_id=None)
                resent = True
            await db.commit()
            return resent

    @asynccontextmanager
    async def _session(self) -> AsyncGenerator[AsyncSession]:
        """Open one database session for a command and close the engine afterwards."""
        engine = make_engine(self._settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                yield db
        finally:
            await engine.dispose()


def main(argv: list[str] | None = None, settings: Settings | None = None, mailer: Mailer | None = None) -> int:
    """Parse the command line, run the command and return the process exit code."""
    parser = argparse.ArgumentParser(prog='python -m scripts.admin', description='Manage admins of smile.')
    commands = parser.add_subparsers(dest='command', required=True)
    invite = commands.add_parser('invite', help='send an invitation link, e.g. to the first person on a new database')
    invite.add_argument('email', help='email address to invite; its domain must be in INVITE_DOMAINS')
    make_admin = commands.add_parser('make-admin', help='give a registered person the admin role')
    make_admin.add_argument('email', help='email address the person registered with')
    args = parser.parse_args(argv)

    settings = settings or get_settings()
    command = AdminCommand(settings, mailer)
    email = args.email.strip().lower()
    if args.command == 'invite':
        return _invite(command, settings, email)
    try:
        changed = asyncio.run(command.make_admin(email))
    except UnknownUserError:
        print(f'No account with the email {email}. Invite the person first: invite {email}', file=sys.stderr)
        return 1
    print(f'{email} is now an admin.' if changed else f'{email} is already an admin. Nothing changed.')
    return 0


def _invite(command: AdminCommand, settings: Settings, email: str) -> int:
    """Run `invite` and print the outcome; the link itself is only in the mail, never in the terminal."""
    try:
        resent = asyncio.run(command.invite(email))
    except DomainNotAllowedError:
        print(f'The domain of {email} is not in INVITE_DOMAINS. Add it there first.', file=sys.stderr)
        return 1
    except AccountExistsError:
        print(f'{email} already has an account. Use make-admin if the person should be admin.', file=sys.stderr)
        return 1
    except MailError:
        # The mailer has already logged the error type; never print settings here, they contain the password.
        print(
            f'Sending via {settings.smtp_host}:{settings.smtp_port} failed. Nothing was stored. Check SMTP_*.',
            file=sys.stderr,
        )
        return 1
    print(f'New link sent to {email}; the old one no longer works.' if resent else f'Invitation sent to {email}.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
