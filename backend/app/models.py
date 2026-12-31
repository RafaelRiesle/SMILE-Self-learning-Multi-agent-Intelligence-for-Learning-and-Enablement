"""
Datenbank-Tabellen.

users                 Konto + Profil + Benachrichtigungs-Einstellungen
user_services         eingeschaltete Dienste (Toggle-Switches) je Nutzer:in
user_service_grants   work data sources an admin granted per user (ADR 0003; no row = no grant)
admin_audit_log       every change to grants, admin roles and accounts, and every invitation action
auth_sessions         Login-Sitzungen (nur der SHA-256-Hash des Cookie-Tokens wird gespeichert)
conversations         Gespräche je Nutzer:in
chat_messages         Nachrichten für die Anzeige im Frontend
agent_turns           vollständiger PydanticAI-Verlauf je Run (JSONB) – daraus wird message_history gebaut
method_applications   „Als angewendet markieren" -> KI-Kompass
insights_snapshots    Home-Überblick aus Artificial Analysis (JSONB, der neueste gilt)
invitations           personal invitation links (only the SHA-256 hash of the token is stored)
password_reset_tokens single-use password reset links (only the hash is stored)
notifications         notifications per user, e.g. the weekly update (at most one per kind and week)
microsoft_connections  a person's Microsoft account for briefings (refresh token only encrypted, ADR 0006)
microsoft_oauth_states pending Microsoft sign-ins (only the hash of the OAuth state is stored)
work_briefings         cards on new mails and appointments (no raw mail text, ADR 0006)
"""

import uuid
from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    false,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base
from .schemas import (
    AiExperience,
    AnswerStyle,
    AuditAction,
    BriefingSource,
    DetailLevel,
    NotificationKind,
    Position,
    Rhythm,
    Scenario,
    ServiceId,
    Weekday,
    WorkDataServiceId,
)


def _now_column() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    """Store one account with profile, settings, admin role, enabled services and grants."""

    __tablename__ = 'users'

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254), unique=True)  # immer kleingeschrieben gespeichert
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(60))
    is_admin: Mapped[bool] = mapped_column(default=False, server_default=false())

    # Profil (IDs, siehe schemas.py)
    position: Mapped[Position | None] = mapped_column(String(32))
    answer_style: Mapped[AnswerStyle | None] = mapped_column(String(32))
    update_day: Mapped[Weekday | None] = mapped_column(String(16))
    ai_experience: Mapped[AiExperience | None] = mapped_column(String(32))
    onboarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    privacy_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # Benachrichtigungen
    notifications_allowed: Mapped[bool] = mapped_column(default=False, server_default=false())
    notification_rhythm: Mapped[Rhythm] = mapped_column(String(16), default='hourly', server_default='hourly')
    notification_detail: Mapped[DetailLevel] = mapped_column(String(16), default='short', server_default='short')

    created_at: Mapped[datetime] = _now_column()

    services: Mapped[list['UserService']] = relationship(
        back_populates='user', cascade='all, delete-orphan', lazy='selectin'
    )
    grants: Mapped[list['UserServiceGrant']] = relationship(
        back_populates='user', cascade='all, delete-orphan', lazy='selectin', foreign_keys='UserServiceGrant.user_id'
    )

    @property
    def enabled_services(self) -> list[ServiceId]:
        return sorted(s.service_id for s in self.services)

    @property
    def granted_services(self) -> list[WorkDataServiceId]:
        """Return the work data sources an admin has granted to this user, sorted."""
        return sorted(g.service_id for g in self.grants)


class UserService(Base):
    __tablename__ = 'user_services'

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    service_id: Mapped[ServiceId] = mapped_column(String(32), primary_key=True)

    user: Mapped[User] = relationship(back_populates='services')


class UserServiceGrant(Base):
    """Store an admin's permission for one person to use one work data source."""

    __tablename__ = 'user_service_grants'

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    service_id: Mapped[WorkDataServiceId] = mapped_column(String(32), primary_key=True)
    # NULL: granted by the admin command in the backend container, or the granting admin was deleted.
    granted_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    granted_at: Mapped[datetime] = _now_column()

    user: Mapped[User] = relationship(back_populates='grants', foreign_keys=[user_id])


class AdminAuditEntry(Base):
    """Record one change to a person's grants, admin role or account, or one invitation action.

    Rows are kept even if the people or invitations involved are deleted; the reference then becomes NULL.
    """

    __tablename__ = 'admin_audit_log'
    __table_args__ = (Index('ix_admin_audit_log_target_created', 'target_user_id', 'created_at'),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    # NULL: changed by the admin command in the backend container, or the admin was deleted.
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    target_user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    action: Mapped[AuditAction] = mapped_column(String(32))
    service_id: Mapped[WorkDataServiceId | None] = mapped_column(String(32))  # only for 'service_grant'
    # Only for 'invitation_*' actions; NULL if the invitation was deleted.
    invitation_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('invitations.id', ondelete='SET NULL'))
    old_value: Mapped[bool] = mapped_column(Boolean)
    new_value: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime] = _now_column()


class AuthSession(Base):
    __tablename__ = 'auth_sessions'

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    created_at: Mapped[datetime] = _now_column()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Invitation(Base):
    """Store one personal invitation link that an admin sent to an email address."""

    __tablename__ = 'invitations'

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254), index=True)  # always stored lowercase
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    # NULL: the inviting admin was deleted.
    invited_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('users.id', ondelete='SET NULL'))
    created_at: Mapped[datetime] = _now_column()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PasswordResetToken(Base):
    """Store one single-use password reset link for an account."""

    __tablename__ = 'password_reset_tokens'

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    created_at: Mapped[datetime] = _now_column()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Conversation(Base):
    __tablename__ = 'conversations'
    __table_args__ = (Index('ix_conversations_user_updated', 'user_id', 'updated_at'),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'))
    title: Mapped[str] = mapped_column(String(120))
    scenario: Mapped[Scenario | None] = mapped_column(String(16))  # 'mail' | 'termin' | None
    created_at: Mapped[datetime] = _now_column()
    updated_at: Mapped[datetime] = _now_column()


class ChatMessage(Base):
    __tablename__ = 'chat_messages'

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    conversation_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('conversations.id', ondelete='CASCADE'), index=True)
    role: Mapped[str] = mapped_column(String(8))  # 'user' | 'smile'
    text: Mapped[str] = mapped_column(Text)
    why: Mapped[str | None] = mapped_column(Text)
    method: Mapped[str | None] = mapped_column(String(200))
    recommended_model: Mapped[str | None] = mapped_column(String(200))
    active_services: Mapped[list[str]] = mapped_column(ARRAY(String(32)), default=list, server_default='{}')
    created_at: Mapped[datetime] = _now_column()


class AgentTurn(Base):
    __tablename__ = 'agent_turns'

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    conversation_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('conversations.id', ondelete='CASCADE'), index=True)
    messages: Mapped[list] = mapped_column(JSONB)  # ModelMessagesTypeAdapter.dump_python(..., mode='json')
    created_at: Mapped[datetime] = _now_column()


class MethodApplication(Base):
    __tablename__ = 'method_applications'
    __table_args__ = (Index('ix_method_applications_user_applied', 'user_id', 'applied_at'),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'))
    method: Mapped[str] = mapped_column(String(200))
    recommended_model: Mapped[str | None] = mapped_column(String(200))
    conversation_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey('conversations.id', ondelete='SET NULL'))
    applied_at: Mapped[datetime] = _now_column()


class InsightsSnapshot(Base):
    """Ein gespeicherter Home-Überblick: {'models', 'news', 'features'} wie vom Agent (/insights) geliefert."""

    __tablename__ = 'insights_snapshots'

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    data: Mapped[dict] = mapped_column(JSONB)
    created_at: Mapped[datetime] = _now_column()


class Notification(Base):
    """Store one notification for one person, e.g. the weekly update; deleted together with the account."""

    __tablename__ = 'notifications'
    __table_args__ = (
        UniqueConstraint('user_id', 'kind', 'period_start', name='uq_notifications_user_kind_period'),
        Index('ix_notifications_user_created', 'user_id', 'created_at'),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'))
    kind: Mapped[NotificationKind] = mapped_column(String(32))
    period_start: Mapped[date] = mapped_column(Date)  # Monday of the week
    items: Mapped[list[dict]] = mapped_column(JSONB)  # [{'text': ..., 'why': ...}], see NotificationItem
    sources: Mapped[list[str]] = mapped_column(ARRAY(String(64)))
    created_at: Mapped[datetime] = _now_column()
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class MicrosoftConnection(Base):
    """Store one person's connected Microsoft account and where the last check for new items stopped."""

    __tablename__ = 'microsoft_connections'

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    account_email: Mapped[str | None] = mapped_column(String(254))
    # Never store the token in plain text: encrypted with MS_TOKEN_KEY (AGALL-146).
    refresh_token_encrypted: Mapped[str] = mapped_column(Text)
    # Graph deltaLinks: the next check asks only for what changed since then (ADR 0006).
    mail_delta_link: Mapped[str | None] = mapped_column(Text)
    calendar_delta_link: Mapped[str | None] = mapped_column(Text)
    state: Mapped[str] = mapped_column(String(24))  # 'connected' | 'reconnect_required'
    created_at: Mapped[datetime] = _now_column()
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class MicrosoftOAuthState(Base):
    """Store one pending Microsoft sign-in, so the callback can check it belongs to this person (CSRF, PKCE)."""

    __tablename__ = 'microsoft_oauth_states'

    state_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    code_verifier: Mapped[str] = mapped_column(String(128))
    created_at: Mapped[datetime] = _now_column()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class WorkBriefing(Base):
    """Store one card on a new mail or appointment; one Graph item gives at most one card."""

    __tablename__ = 'work_briefings'
    __table_args__ = (
        UniqueConstraint('user_id', 'source', 'graph_item_id', name='uq_work_briefings_user_source_item'),
        Index('ix_work_briefings_user_created', 'user_id', 'created_at'),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'))
    source: Mapped[BriefingSource] = mapped_column(String(16))
    graph_item_id: Mapped[str] = mapped_column(String(512))
    title: Mapped[str] = mapped_column(String(255))
    occurred_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    summary: Mapped[str] = mapped_column(Text)
    recommendation: Mapped[str] = mapped_column(Text)
    method: Mapped[str | None] = mapped_column(String(200))
    recommended_model: Mapped[str | None] = mapped_column(String(200))
    created_at: Mapped[datetime] = _now_column()
