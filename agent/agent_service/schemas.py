"""
Interner Vertrag Backend <-> Agent (JSON in snake_case).

Gegenstück im Backend: backend/app/agent_client.py – Änderungen hier dort nachziehen.
"""

from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, Field

Position = Literal['project_manager', 'leadership', 'marketing', 'specialist']
AnswerStyle = Literal['concise', 'examples', 'detailed']
Weekday = Literal['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
# Known data sources until the service catalog replaces this set (AGALL-126, ADR 0005).
# Must list the same ids as SERVICE_IDS in backend/app/schemas.py (checked by the contract tests).
SERVICE_IDS: frozenset[str] = frozenset(
    {
        'artificial_analysis',
        'microsoft_learn',
        'microsoft_roadmap',
        'openai_docs',
        'claude_docs',
        'outlook',
        'calendar',
        'jira',
        'confluence',
    }
)


def _known_service(service_id: str) -> str:
    """Reject a service id that is not a known data source."""
    if service_id not in SERVICE_IDS:
        raise ValueError(f'Unbekannter Dienst: {service_id}')
    return service_id


# A checked string instead of a Literal, so a new data source does not change the contract (ADR 0005).
ServiceId = Annotated[str, Field(pattern=r'^[a-z][a-z0-9_]{1,31}$'), AfterValidator(_known_service)]
# ADR 0003: work_data sources are off by default and need an admin's grant per person.
ServiceCategory = Literal['public', 'work_data']


class UserProfile(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    position: Position | None = None
    answer_style: AnswerStyle | None = None
    update_day: Weekday | None = None


class RunRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=8000)
    profile: UserProfile
    enabled_services: list[ServiceId] = Field(default_factory=list)
    # Bisheriger PydanticAI-Verlauf (vom Backend aus PostgreSQL geladen), JSON-Form
    history: list[dict[str, Any]] = Field(default_factory=list)


class SmileAnswer(BaseModel):
    """Strukturierte Ausgabe des Agents (output_type)."""

    text: str = Field(description='Die Antwort an die Nutzer:in, auf Deutsch, in Du-Form.')
    why: str | None = Field(
        default=None, description='Ein kurzer Satz, warum der Vorschlag passt (beginnt mit „Warum?“).'
    )
    method: str | None = Field(default=None, description='Name der vorgeschlagenen Methode, falls vorhanden.')
    recommended_model: str | None = Field(default=None, description='Vorgeschlagenes KI-Modell, falls vorhanden.')


class RunResponse(SmileAnswer):
    active_services: list[ServiceId] = Field(default_factory=list)
    # Neue PydanticAI-Nachrichten dieses Runs – das Backend speichert sie als nächsten Verlaufsschritt
    new_messages: list[dict[str, Any]]


class ServiceInfo(BaseModel):
    """Describe one data source: its label, whether the agent can reach it and its ADR 0003 category."""

    id: ServiceId
    label: str
    available: bool
    category: ServiceCategory
