"""
Interner Vertrag Backend <-> Agent (JSON in snake_case).

Gegenstück im Backend: backend/app/agent_client.py – Änderungen hier dort nachziehen.
"""

from typing import Any, Literal

from pydantic import BaseModel, Field

Position = Literal['project_manager', 'leadership', 'marketing', 'specialist']
AnswerStyle = Literal['concise', 'examples', 'detailed']
Weekday = Literal['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
ServiceId = Literal['artificial_analysis', 'outlook', 'calendar', 'jira', 'confluence']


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
    id: ServiceId
    label: str
    available: bool
