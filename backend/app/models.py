"""
Datenbank-Tabellen.

users                 Konto + Profil + Benachrichtigungs-Einstellungen
user_services         eingeschaltete Dienste (Toggle-Switches) je Nutzer:in
auth_sessions         Login-Sitzungen (nur der SHA-256-Hash des Cookie-Tokens wird gespeichert)
conversations         Gespräche je Nutzer:in
chat_messages         Nachrichten für die Anzeige im Frontend
agent_turns           vollständiger PydanticAI-Verlauf je Run (JSONB) – daraus wird message_history gebaut
method_applications   „Als angewendet markieren" -> KI-Kompass
insights_snapshots    Home-Überblick aus Artificial Analysis (JSONB, der neueste gilt)
"""

import uuid
from datetime import datetime

from sqlalchemy import BigInteger, DateTime, ForeignKey, Index, String, Text, false, func
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base
from .schemas import AnswerStyle, DetailLevel, Position, Rhythm, Scenario, ServiceId, Weekday


def _now_column() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    __tablename__ = 'users'

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    email: Mapped[str] = mapped_column(String(254), unique=True)  # immer kleingeschrieben gespeichert
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(60))

    # Profil (IDs, siehe schemas.py)
    position: Mapped[Position | None] = mapped_column(String(32))
    answer_style: Mapped[AnswerStyle | None] = mapped_column(String(32))
    update_day: Mapped[Weekday | None] = mapped_column(String(16))
    onboarded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    # Benachrichtigungen
    notifications_allowed: Mapped[bool] = mapped_column(default=False, server_default=false())
    notification_rhythm: Mapped[Rhythm] = mapped_column(String(16), default='hourly', server_default='hourly')
    notification_detail: Mapped[DetailLevel] = mapped_column(String(16), default='short', server_default='short')

    created_at: Mapped[datetime] = _now_column()

    services: Mapped[list['UserService']] = relationship(
        back_populates='user', cascade='all, delete-orphan', lazy='selectin'
    )

    @property
    def enabled_services(self) -> list[ServiceId]:
        return sorted(s.service_id for s in self.services)


class UserService(Base):
    __tablename__ = 'user_services'

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    service_id: Mapped[ServiceId] = mapped_column(String(32), primary_key=True)

    user: Mapped[User] = relationship(back_populates='services')


class AuthSession(Base):
    __tablename__ = 'auth_sessions'

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    created_at: Mapped[datetime] = _now_column()
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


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
    """Ein gespeicherter Home-Überblick: {'models': [...], 'news': [...]} wie vom Agent (/insights) geliefert."""

    __tablename__ = 'insights_snapshots'

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    data: Mapped[dict] = mapped_column(JSONB)
    created_at: Mapped[datetime] = _now_column()
