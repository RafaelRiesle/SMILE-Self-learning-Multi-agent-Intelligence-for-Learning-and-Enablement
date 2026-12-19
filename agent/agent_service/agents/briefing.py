"""The briefing agent: summarizes new mails and appointments and recommends how AI can help (ADR 0006)."""

from dataclasses import dataclass

from pydantic_ai import Agent, RunContext
from pydantic_ai.models import Model

from ..briefings import BriefingDrafts
from ..instructions import BRIEFING_INSTRUCTIONS, build_profile_instructions
from ..schemas import UserProfile
from .base import BaseAgent


@dataclass
class BriefingDeps:
    """Per-request data for the dynamic instructions: only the profile (IDs and the name)."""

    profile: UserProfile


class BriefingAgent(BaseAgent[BriefingDeps, BriefingDrafts]):
    """Answer one draft per item; deliberately without tools, because the items are untrusted text."""

    def _build(self, model: Model | str) -> Agent[BriefingDeps, BriefingDrafts]:
        """Create the agent with fixed instructions, the profile and no toolsets."""
        agent = Agent(
            model,
            name='smile-briefings',
            deps_type=BriefingDeps,
            output_type=BriefingDrafts,
            instructions=BRIEFING_INSTRUCTIONS,
            defer_model_check=True,  # allows import and tests without an API key
        )

        @agent.instructions(name='profile')
        def profile_instructions(ctx: RunContext[BriefingDeps]) -> str:
            """Describe the user's profile, so wording and examples fit."""
            return build_profile_instructions(ctx.deps.profile)

        return agent
