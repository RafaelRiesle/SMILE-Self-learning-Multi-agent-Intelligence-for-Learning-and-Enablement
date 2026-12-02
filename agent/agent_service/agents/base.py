"""Common base class for all SMILE agents."""

from abc import ABC, abstractmethod
from collections.abc import Generator, Sequence
from contextlib import contextmanager

from pydantic_ai import Agent
from pydantic_ai.agent import AgentRunResult
from pydantic_ai.messages import ModelMessage
from pydantic_ai.models import Model
from pydantic_ai.toolsets import AbstractToolset


class BaseAgent[DepsT, OutputT](ABC):
    """Wrap a Pydantic AI agent behind one stateless ask() method."""

    def __init__(self, model: Model | str) -> None:
        """Build the underlying Pydantic AI agent for the given model."""
        self._agent = self._build(model)

    @abstractmethod
    def _build(self, model: Model | str) -> Agent[DepsT, OutputT]:
        """Create the configured Pydantic AI agent (prompt, instructions, own tools)."""

    async def ask(
        self,
        prompt: str,
        *,
        deps: DepsT,
        history: Sequence[ModelMessage] | None = None,
        toolsets: Sequence[AbstractToolset[DepsT]] | None = None,
    ) -> AgentRunResult[OutputT]:
        """Answer one prompt; history and per-request toolsets come from the caller."""
        return await self._agent.run(prompt, deps=deps, message_history=history, toolsets=toolsets)

    @contextmanager
    def override(self, *, model: Model) -> Generator[None]:
        """Temporarily replace the model, e.g. with FunctionModel in tests."""
        with self._agent.override(model=model):
            yield
