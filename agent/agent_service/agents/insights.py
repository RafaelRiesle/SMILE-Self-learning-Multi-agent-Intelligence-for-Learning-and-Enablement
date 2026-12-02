"""The insights agent: builds the home page overview from Artificial Analysis data."""

from pydantic_ai import Agent
from pydantic_ai.models import Model

from ..insights import InsightsResult
from ..instructions import INSIGHTS_INSTRUCTIONS
from .base import BaseAgent

INSIGHTS_PROMPT = 'Erstelle den aktuellen Überblick für die SMILE-Startseite.'


class InsightsAgent(BaseAgent[None, InsightsResult]):
    """Summarize current model ratings; the Artificial Analysis toolset is passed per request."""

    def _build(self, model: Model | str) -> Agent[None, InsightsResult]:
        """Create the agent with a fixed output schema."""
        return Agent(
            model,
            name='smile-insights',
            output_type=InsightsResult,
            instructions=INSIGHTS_INSTRUCTIONS,
            defer_model_check=True,
        )
