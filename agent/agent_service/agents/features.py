"""The features agent: finds new Microsoft 365 features with an AI connection in Microsoft Learn."""

import asyncio
import logging

from pydantic_ai import Agent
from pydantic_ai.models import Model
from pydantic_ai.toolsets import AbstractToolset

from ..insights import FeaturesDraft
from ..instructions import FEATURES_INSTRUCTIONS
from .base import BaseAgent

log = logging.getLogger('smile.agent')

FEATURES_PROMPT = 'Finde die neuesten Funktionen aus Microsoft 365 für die SMILE-Startseite.'
# Well below the backend's insights_timeout (300 s), so a slow Microsoft Learn never holds back models and news.
FEATURES_TIMEOUT_SECONDS = 120.0


class FeaturesAgent(BaseAgent[None, FeaturesDraft]):
    """Describe new Microsoft 365 features by their benefit; the Microsoft Learn toolset is passed per request."""

    def __init__(self, model: Model | str, timeout: float = FEATURES_TIMEOUT_SECONDS) -> None:
        """Build the agent; `timeout` caps one run, after which the overview comes without features."""
        super().__init__(model)
        self._timeout = timeout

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
        """Return the features found in Microsoft Learn, or None if it is not connected, fails or is too slow."""
        if toolset is None:
            return None
        try:
            result = await asyncio.wait_for(
                self.ask(FEATURES_PROMPT, deps=None, toolsets=[toolset]), timeout=self._timeout
            )
        except TimeoutError:
            log.warning('Funktionen aus Microsoft Learn: nach %.0f s abgebrochen', self._timeout)
            return None
        except Exception:  # noqa: BLE001 – the overview must still come without features (AGALL-166)
            log.exception('Funktionen aus Microsoft Learn nicht abrufbar')
            return None
        return result.output
