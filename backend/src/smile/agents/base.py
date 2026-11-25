from abc import ABC, abstractmethod
from typing import Self

from pydantic_ai import Agent
from pydantic_ai.messages import ModelMessage

from smile.config import Settings
from smile.deps import AgentDeps


class BaseAgent[OutputT](ABC):
    """Gemeinsame Hülle für alle smile-Agenten."""

    name: str = "base"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._agent: Agent[AgentDeps, OutputT] = self._build()

    @abstractmethod
    def _build(self) -> Agent[AgentDeps, OutputT]:
        """Baut den Pydantic-AI-Agenten. Jede Unterklasse definiert ihren eigenen."""

    @property
    def model_settings(self) -> dict:
        return {
            "temperature": self.settings.llm_temperature,
            "max_tokens": self.settings.llm_max_tokens,
        }

    async def ask(  # noqa: ANN201
        self,
        prompt: str,
        deps: AgentDeps | None = None,
        history: list[ModelMessage] | None = None,
    ):
        """Stellt eine Frage und gibt das vollständige Ergebnis zurück."""
        return await self._agent.run(
            prompt,
            deps=deps or AgentDeps(),
            message_history=history,
            model_settings=self.model_settings,
        )

    async def __aenter__(self) -> Self:
        await self._agent.__aenter__()
        return self

    async def __aexit__(self, *exc: object) -> None:
        await self._agent.__aexit__(*exc)
