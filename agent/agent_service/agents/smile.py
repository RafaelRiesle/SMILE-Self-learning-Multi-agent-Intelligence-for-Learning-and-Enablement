"""The SMILE chat agent: base prompt plus profile- and service-dependent instructions."""

from dataclasses import dataclass, field

from pydantic_ai import Agent, RunContext
from pydantic_ai.models import Model

from ..instructions import BASE_INSTRUCTIONS, build_profile_instructions, build_service_instructions
from ..schemas import ServiceId, SmileAnswer, UserProfile
from .base import BaseAgent


@dataclass
class SmileDeps:
    """Per-request data the SMILE agent needs for its dynamic instructions."""

    profile: UserProfile
    active_services: list[ServiceId] = field(default_factory=list)


class SmileAgent(BaseAgent[SmileDeps, SmileAnswer]):
    """Answer user questions; MCP toolsets are passed per request via ask(toolsets=...)."""

    def _build(self, model: Model | str) -> Agent[SmileDeps, SmileAnswer]:
        """Create the agent; instructions are rebuilt from deps on every run."""
        agent = Agent(
            model,
            name='smile',
            deps_type=SmileDeps,
            output_type=SmileAnswer,
            instructions=BASE_INSTRUCTIONS,
            defer_model_check=True,  # allows import and tests without an API key
        )

        @agent.instructions(name='profile')
        def profile_instructions(ctx: RunContext[SmileDeps]) -> str:
            """Describe the user's profile."""
            return build_profile_instructions(ctx.deps.profile)

        @agent.instructions(name='services')
        def service_instructions(ctx: RunContext[SmileDeps]) -> str:
            """List the data sources enabled for this request."""
            return build_service_instructions(ctx.deps.active_services)

        return agent
