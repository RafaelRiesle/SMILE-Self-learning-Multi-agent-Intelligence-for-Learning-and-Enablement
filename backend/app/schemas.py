"""
API-Vertrag zwischen Frontend und Backend.

Das Frontend schickt/erhält camelCase-JSON (z. B. `answerStyle`, `enabledServices`);
Python arbeitet intern mit snake_case. Profilwerte sind feste IDs (keine Freitexte),
damit sie gefahrlos in die Agent-Instructions übernommen werden können.
"""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from pydantic.alias_generators import to_camel

Position = Literal['project_manager', 'leadership', 'marketing', 'specialist']
AnswerStyle = Literal['concise', 'examples', 'detailed']
Weekday = Literal['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
ServiceId = Literal['artificial_analysis', 'outlook', 'calendar', 'jira', 'confluence']
Rhythm = Literal['event', 'hourly', 'daily']
DetailLevel = Literal['short', 'reasoned']
Scenario = Literal['mail', 'termin']


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


# --- Auth -------------------------------------------------------------------------------------


class RegisterRequest(CamelModel):
    name: str = Field(min_length=1, max_length=60)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)

    @field_validator('name')
    @classmethod
    def strip_name(cls, v: str) -> str:
        v = ' '.join(v.split())
        if not v:
            raise ValueError('Name darf nicht leer sein')
        return v


class LoginRequest(CamelModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


# --- Profil (/api/me) --------------------------------------------------------------------------


class NotificationSettings(CamelModel):
    allowed: bool = False
    rhythm: Rhythm = 'hourly'
    detail: DetailLevel = 'short'


class NotificationSettingsUpdate(CamelModel):
    allowed: bool | None = None
    rhythm: Rhythm | None = None
    detail: DetailLevel | None = None


class MeResponse(CamelModel):
    id: uuid.UUID
    email: str
    name: str
    position: Position | None = None
    answer_style: AnswerStyle | None = None
    update_day: Weekday | None = None
    onboarded: bool
    notifications: NotificationSettings
    enabled_services: list[ServiceId]
    applied_methods_this_week: int


class MeUpdate(CamelModel):
    """Alle Felder optional – nur gesetzte Felder werden geändert."""

    name: str | None = Field(default=None, min_length=1, max_length=60)
    position: Position | None = None
    answer_style: AnswerStyle | None = None
    update_day: Weekday | None = None
    onboarded: bool | None = None
    notifications: NotificationSettingsUpdate | None = None
    enabled_services: list[ServiceId] | None = None


class MethodAppliedRequest(CamelModel):
    method: str = Field(min_length=1, max_length=200)
    recommended_model: str | None = Field(default=None, max_length=200)
    conversation_id: uuid.UUID | None = None


class MethodAppliedResponse(CamelModel):
    applied_methods_this_week: int


# --- Chat --------------------------------------------------------------------------------------


class ChatContext(CamelModel):
    """Beispiel-Anlass aus dem Frontend (E-Mail/Termin). Wird NICHT in die Instructions übernommen."""

    source: str = Field(max_length=40)
    title: str = Field(max_length=200)
    detail: str = Field(max_length=1000)


class ChatRequest(CamelModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: uuid.UUID | None = None
    scenario: Scenario | None = None
    context: ChatContext | None = None


class ChatResponse(CamelModel):
    conversation_id: uuid.UUID
    text: str
    why: str | None = None
    method: str | None = None
    recommended_model: str | None = None
    active_services: list[ServiceId] = Field(default_factory=list)


# --- Verläufe ----------------------------------------------------------------------------------


class ConversationSummary(CamelModel):
    id: uuid.UUID
    title: str
    scenario: Scenario | None = None
    updated_at: datetime


class ChatMessageOut(CamelModel):
    role: Literal['user', 'smile']
    text: str
    why: str | None = None
    method: str | None = None
    recommended_model: str | None = None
    active_services: list[ServiceId] = Field(default_factory=list)
    created_at: datetime


class ConversationDetail(ConversationSummary):
    messages: list[ChatMessageOut]
    applied_methods: list[str] = Field(
        default_factory=list, description='In diesem Gespräch bereits angewendete Methoden'
    )


class ServiceInfo(CamelModel):
    id: ServiceId
    label: str
    available: bool


# --- Home-Überblick (Artificial Analysis) ------------------------------------------------------

UseCase = Literal['texts', 'planning', 'documents']


class InsightsModel(CamelModel):
    use_case: UseCase
    model: str
    creator: str | None = None
    highlight: str | None = None
    description: str
    url: str | None = None


class InsightsNews(CamelModel):
    date: str | None = None
    title: str
    description: str
    url: str | None = None


class InsightsResponse(CamelModel):
    # ok = gespeicherter Stand vorhanden · refreshing = wird gerade abgerufen · unavailable = (noch) nichts da
    status: Literal['ok', 'refreshing', 'unavailable']
    as_of: datetime | None = None
    models: list[InsightsModel] = Field(default_factory=list)
    news: list[InsightsNews] = Field(default_factory=list)
    message: str | None = None
