"""Invitations for admins: invite a person by email, list open invitations, resend and revoke them (AGALL-111).

Every action writes one admin_audit_log row (AGALL-117). Mails are sent after the rows are flushed but before the
caller commits, so a failed mail rolls everything back: no invitation without a mail, and a failed resend keeps
the old link valid.
"""

import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .mail import Mail, Mailer
from .models import AdminAuditEntry, Invitation, User
from .schemas import AuditAction
from .security import hash_token
from .settings import Settings

INVITATION_VALIDITY = timedelta(days=7)
INVITATION_SUBJECT = 'Du bist zu smile eingeladen'


class DomainNotAllowedError(Exception):
    """Signal that the email's domain is not in INVITE_DOMAINS."""


class AccountExistsError(Exception):
    """Signal that an account with this email already exists."""


class OpenInvitationExistsError(Exception):
    """Signal that this email already has an invitation that is neither accepted nor revoked."""


class UnknownInvitationError(Exception):
    """Signal that no open invitation exists for the given id."""


class InvitationService:
    """Create, list, resend and revoke invitations and record every action in the audit log."""

    def __init__(self, db: AsyncSession, mailer: Mailer, settings: Settings) -> None:
        """Keep the request's database session, the mailer and the settings for domains and links."""
        self._db = db
        self._mailer = mailer
        self._settings = settings

    async def create(self, email: str, actor_id: uuid.UUID) -> Invitation:
        """Invite `email` and send the link; raise before writing anything if the address may not be invited."""
        email = email.strip().lower()
        if email.rsplit('@', 1)[-1] not in self._settings.invite_domain_list:
            raise DomainNotAllowedError
        if await self._db.scalar(select(User.id).where(User.email == email)) is not None:
            raise AccountExistsError
        if await self._db.scalar(select(Invitation.id).where(Invitation.email == email, *self._open())) is not None:
            raise OpenInvitationExistsError

        now = datetime.now(UTC)
        invitation = Invitation(id=uuid.uuid4(), email=email, invited_by_id=actor_id, created_at=now)
        token = self._new_token(invitation, now)
        self._db.add(invitation)
        # Write the invitation first: the audit row's foreign key points to it, and without a relationship
        # SQLAlchemy does not know that order.
        await self._db.flush()
        self._audit(actor_id, invitation, 'invitation_sent', False, True)
        await self._db.flush()
        await self._send(invitation, token)
        return invitation

    async def list_open(self) -> list[Invitation]:
        """Return invitations that are neither accepted nor revoked, expired ones included, newest first."""
        return list(
            await self._db.scalars(select(Invitation).where(*self._open()).order_by(Invitation.created_at.desc()))
        )

    async def resend(self, invitation_id: uuid.UUID, actor_id: uuid.UUID) -> Invitation:
        """Send a new link with a new 7-day validity; the old link stops working."""
        invitation = await self._get_open(invitation_id)
        token = self._new_token(invitation, datetime.now(UTC))
        self._audit(actor_id, invitation, 'invitation_resent', True, True)
        await self._db.flush()
        await self._send(invitation, token)
        return invitation

    async def revoke(self, invitation_id: uuid.UUID, actor_id: uuid.UUID) -> None:
        """Close an open invitation so its link can no longer create an account."""
        invitation = await self._get_open(invitation_id)
        invitation.revoked_at = datetime.now(UTC)
        self._audit(actor_id, invitation, 'invitation_revoked', True, False)
        await self._db.flush()

    @staticmethod
    def _open() -> tuple:
        """Return the conditions for an invitation that is neither accepted nor revoked."""
        return Invitation.accepted_at.is_(None), Invitation.revoked_at.is_(None)

    async def _get_open(self, invitation_id: uuid.UUID) -> Invitation:
        """Load and lock an open invitation, so a concurrent resend or revoke waits for this one."""
        invitation = await self._db.scalar(
            select(Invitation)
            .where(Invitation.id == invitation_id, *self._open())
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if invitation is None:
            raise UnknownInvitationError
        return invitation

    @staticmethod
    def _new_token(invitation: Invitation, now: datetime) -> str:
        """Give the invitation a fresh token and expiry; store only the hash and return the token for the mail."""
        token = secrets.token_urlsafe(32)
        invitation.token_hash = hash_token(token)
        invitation.expires_at = now + INVITATION_VALIDITY
        return token

    async def _send(self, invitation: Invitation, token: str) -> None:
        """Mail the personal link; the token sits in the URL fragment so it never reaches server logs."""
        link = f'{self._settings.public_url}/einladung#{token}'
        until = invitation.expires_at.strftime('%d.%m.%Y')
        text = (
            'Hallo,\n\n'
            'du wurdest zu smile eingeladen, deinem persönlichen KI-Lernbegleiter.\n\n'
            f'Über diesen Link legst du dein Konto an:\n{link}\n\n'
            f'Der Link gilt bis zum {until} und funktioniert nur einmal.\n'
            'Wenn du mit dieser Einladung nichts anfangen kannst, ignoriere diese Mail einfach.\n\n'
            'Dein smile-Team\n'
        )
        await self._mailer.send(Mail(to=invitation.email, subject=INVITATION_SUBJECT, text=text))

    def _audit(
        self, actor_id: uuid.UUID, invitation: Invitation, action: AuditAction, old_value: bool, new_value: bool
    ) -> None:
        """Add one admin_audit_log row for an invitation action (target_user_id stays NULL: no account yet)."""
        self._db.add(
            AdminAuditEntry(
                actor_id=actor_id,
                invitation_id=invitation.id,
                action=action,
                old_value=old_value,
                new_value=new_value,
            )
        )
