"""
Der SMILE-Agent.

- Statische Grund-Instructions + dynamische Instructions aus den Deps (Profil, aktive Dienste).
- PydanticAI ruft die @instructions-Funktionen bei JEDEM Run neu auf: Ändert die Nutzer:in
  ihr Profil im Frontend, gilt das sofort ab der nächsten Nachricht – auch mitten im Gespräch.
- MCP-Toolsets werden nicht fest am Agent registriert, sondern pro Run übergeben (main.py).
"""

from dataclasses import dataclass, field

from pydantic_ai import Agent, RunContext

from .instructions import BASE_INSTRUCTIONS, build_profile_instructions, build_service_instructions
from .schemas import ServiceId, SmileAnswer, UserProfile
from .settings import get_settings


@dataclass
class SmileDeps:
    profile: UserProfile
    active_services: list[ServiceId] = field(default_factory=list)


smile_agent = Agent(
    get_settings().model,
    name='smile',
    deps_type=SmileDeps,
    output_type=SmileAnswer,
    instructions=BASE_INSTRUCTIONS,
    defer_model_check=True,  # erlaubt Import/Tests ohne API-Key
)


@smile_agent.instructions(name='profile')
def profile_instructions(ctx: RunContext[SmileDeps]) -> str:
    return build_profile_instructions(ctx.deps.profile)


@smile_agent.instructions(name='services')
def service_instructions(ctx: RunContext[SmileDeps]) -> str:
    return build_service_instructions(ctx.deps.active_services)
