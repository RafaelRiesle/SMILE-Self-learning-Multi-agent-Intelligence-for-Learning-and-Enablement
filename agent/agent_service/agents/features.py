"""The features agent: finds new Microsoft 365 features with an AI connection in Microsoft Learn."""

import logging

from pydantic_ai import Agent
from pydantic_ai.models import Model
from pydantic_ai.toolsets import AbstractToolset

from ..insights import FeaturesDraft
from ..instructions import FEATURES_INSTRUCTIONS
from .base import BaseAgent

log = logging.getLogger('smile.agent')

FEATURES_PROMPT = 'Finde die neuesten Funktionen aus Microsoft 365 für die SMILE-Startseite.'


class FeaturesAgent(BaseAgent[None, FeaturesDraft]):
    """Describe new Microsoft 365 features by their benefit; the Microsoft Learn toolset is passed per request."""

    def _build(self, model: Model | str) -> Agent[None, FeaturesDraft]:
        """Create the agent with a fixed output schema."""
        return Agent(
            model,
            name='smile-features',
            output_type=FeaturesDraft,
            instructions=FEATURES_INSTRUCTIONS,
            defer_model_check=True,
        )

    async def find(self, toolset: AbstractToolset[None] | None) -> FeaturesDraft | None:
        """Return the features found in Microsoft Learn, or None if it is not connected or the run fails."""
        if toolset is None:
            return None
        try:
            result = await self.ask(FEATURES_PROMPT, deps=None, toolsets=[toolset])
        except Exception:  # noqa: BLE001 – the overview must still come without features (AGALL-166)
            log.exception('Funktionen aus Microsoft Learn nicht abrufbar')
            return None
        return result.output
