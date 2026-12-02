from dataclasses import dataclass

import pytest
from pydantic_ai import Agent, RunContext
from pydantic_ai.messages import ModelMessage, ModelResponse, TextPart
from pydantic_ai.models import Model
from pydantic_ai.models.function import AgentInfo, FunctionModel

from agent_service.agents.base import BaseAgent

pytestmark = pytest.mark.anyio


@dataclass
class EchoDeps:
    """Hold the name the echo agent greets."""

    name: str


class EchoAgent(BaseAgent[EchoDeps, str]):
    """Greet the user from deps; minimal subclass for testing BaseAgent."""

    def _build(self, model: Model | str) -> Agent[EchoDeps, str]:
        """Create an agent with one dynamic instruction."""
        agent = Agent(model, deps_type=EchoDeps, output_type=str)

        @agent.instructions
        def greet(ctx: RunContext[EchoDeps]) -> str:
            """Greet the user by name."""
            return f'Greet {ctx.deps.name}.'

        return agent


def echo_instructions(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    """Answer with the instructions and the number of messages the model received."""
    return ModelResponse(parts=[TextPart(f'{info.instructions}|{len(messages)}')])


async def test_ask_uses_deps_for_dynamic_instructions() -> None:
    result = await EchoAgent(FunctionModel(echo_instructions)).ask('Hi', deps=EchoDeps(name='Alex'))
    assert result.output == 'Greet Alex.|1'


async def test_ask_with_history_continues_conversation() -> None:
    agent = EchoAgent(FunctionModel(echo_instructions))
    first = await agent.ask('Hi', deps=EchoDeps(name='Alex'))
    second = await agent.ask('Again', deps=EchoDeps(name='Alex'), history=first.new_messages())
    assert second.output.endswith('|3')
