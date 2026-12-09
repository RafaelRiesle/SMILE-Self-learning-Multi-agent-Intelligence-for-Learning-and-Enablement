"""
API-Vertrag zwischen Frontend und Backend.

Das Frontend schickt/erhält camelCase-JSON (z. B. `answerStyle`, `enabledServices`);
Python arbeitet intern mit snake_case. Profilwerte sind feste IDs (keine Freitexte),
damit sie gefahrlos in die Agent-Instructions übernommen werden können.
"""

import uuid
from datetime import datetime
from typing import Annotated, Literal, get_args

from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
from pydantic.alias_generators import to_camel
from pydantic.json_schema import SkipJsonSchema

Position = Literal['project_manager', 'leadership', 'marketing', 'specialist']
AnswerStyle = Literal['concise', 'examples', 'detailed']
Weekday = Literal['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
ServiceId = Literal['artificial_analysis', 'outlook', 'calendar', 'jira', 'confluence']
# Work data sources (ADR 0003): off by default, a person needs an admin's grant per source. Subset of ServiceId.
WorkDataServiceId = Literal['outlook', 'calendar', 'jira', 'confluence']
WORK_DATA_SERVICES: frozenset[WorkDataServiceId] = frozenset(get_args(WorkDataServiceId))
# What an admin_audit_log row records: a granted/revoked data source, a granted/revoked admin role,
# a deleted account (old_value True -> new_value False) or an invitation action (AGALL-117).
# Invitation rows have target_user_id NULL (no account yet) and invitation_id set:
#   invitation_sent False -> True, invitation_resent True -> True, invitation_revoked True -> False.
AuditAction = Literal[
    'service_grant', 'admin_role', 'account_deleted', 'invitation_sent', 'invitation_resent', 'invitation_revoked'
]
Rhythm = Literal['event', 'hourly', 'daily']
DetailLevel = Literal['short', 'reasoned']
Scenario = Literal['mail', 'termin']


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


# --- Auth -------------------------------------------------------------------------------------
def _clean_name(v: str) -> str:
    """Collapse whitespace in a display name and reject names that are only whitespace."""
    v = ' '.join(v.split())
    if not v:
        raise ValueError('Name darf nicht leer sein')
    return v


# Shared rules, so registering, accepting an invitation, resetting and changing a password cannot drift apart.
Name = Annotated[str, Field(min_length=1, max_length=60), AfterValidator(_clean_name)]
Password = Annotated[str, Field(min_length=10, max_length=128)]
# Raw token from an invitation or reset link; the database stores only its SHA-256 hash.
Token = Annotated[str, Field(min_length=20, max_length=128)]
# Emails are stored lowercase (users.email, invitations.email), so lookups never miss on case.
LowerEmail = Annotated[EmailStr, AfterValidator(str.lower)]


class RegisterRequest(CamelModel):
    name: Name
    email: EmailStr
    password: Password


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
    """Return the current user's profile, settings and role to the frontend."""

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
    is_admin: bool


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
    """Describe one data source: reachable by the agent and granted to the current user."""

    id: ServiceId
    label: str
    available: bool
    granted: bool = Field(description='True for public sources and for work data sources an admin granted to this user')


# --- Admin: user management (/api/admin) --------------------------------------------------------


class AdminUserSummary(CamelModel):
    """Describe one person in the admin's user management list."""

    id: uuid.UUID
    email: str
    name: str
    is_admin: bool
    granted_services: list[WorkDataServiceId]


class AdminUserUpdate(CamelModel):
    """Change a person's admin role or grants; only set fields change."""

    # SkipJsonSchema: leaving a field out means "unchanged", but null is not part of the contract.
    is_admin: bool | SkipJsonSchema[None] = None
    # Replaces the whole set of grants, like MeUpdate.enabled_services.
    granted_services: list[WorkDataServiceId] | SkipJsonSchema[None] = None

    @model_validator(mode='before')
    @classmethod
    def reject_null(cls, data: object) -> object:
        """Reject an explicit null in an own field, which would otherwise be written as NULL into a NOT NULL column."""
        if isinstance(data, dict):
            own = {name for field, info in cls.model_fields.items() for name in (field, info.alias) if name}
            nulls = [key for key, value in data.items() if value is None and key in own]
            if nulls:
                raise ValueError(f'Diese Felder dürfen nicht null sein: {", ".join(nulls)}')
        return data

    @field_validator('granted_services')
    @classmethod
    def unique_services(cls, v: list[WorkDataServiceId] | None) -> list[WorkDataServiceId] | None:
        """Remove duplicates and sort, because each grant is one row with (user_id, service_id) as key."""
        return None if v is None else sorted(set(v))


# --- Invitations, password reset and account (AGALL-107) ---------------------------------------


class InvitationCreate(CamelModel):
    """Invite one email address; the endpoint checks its domain against INVITE_DOMAINS."""

    email: LowerEmail


class InvitationSummary(CamelModel):
    """Describe one open invitation in the admin's list."""

    id: uuid.UUID
    email: str
    created_at: datetime
    expires_at: datetime


class InvitationCheckRequest(CamelModel):
    """Ask whether an invitation link is still valid; the token travels in the body, never in the URL path."""

    token: Token


class InvitationInfo(CamelModel):
    """Tell the registration page which email the invitation is for and until when it is valid."""

    email: str
    expires_at: datetime


class InvitationAcceptRequest(CamelModel):
    """Create an account from an invitation; the email comes from the invitation, not from the client."""

    token: Token
    name: Name
    password: Password
    privacy_accepted: bool = False


class PasswordResetRequest(CamelModel):
    """Ask for a password reset mail; the answer is the same for known and unknown emails."""

    email: LowerEmail


class PasswordResetConfirm(CamelModel):
    """Set a new password with the token from the reset mail."""

    token: Token
    password: Password


class PasswordChangeRequest(CamelModel):
    """Change the logged-in person's password after checking the current one."""

    current_password: str = Field(min_length=1, max_length=128)
    new_password: Password


class AccountDeleteRequest(CamelModel):
    """Confirm deleting the own account with the current password."""

    password: str = Field(min_length=1, max_length=128)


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
