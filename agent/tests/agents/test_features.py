"""FeaturesAgent: reads Microsoft Learn and returns new Microsoft 365 features as a fixed schema."""

import asyncio

from fastmcp import FastMCP
from pydantic_ai.messages import ModelMessage, ModelResponse, ToolCallPart, ToolReturnPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from agent_service.agents.features import FEATURES_PROMPT, FeaturesAgent
from agent_service.insights import FeaturesDraft
from agent_service.mcp_registry import build_registry
from agent_service.settings import Settings

from ..conftest import TOKEN

learn = FastMCP('microsoft_learn')


@learn.tool(annotations={'readOnlyHint': True})
def microsoft_docs_search(query: str) -> str:
    return 'Microsoft 365 Copilot release notes: Copilot in Teams fasst Chats zusammen. https://learn.microsoft.com/x'


def test_features_agent_uses_only_microsoft_learn_tools() -> None:
    seen: list[set[str]] = []

    def model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        seen.append({t.name for t in info.function_tools})
        if not any(isinstance(p, ToolReturnPart) for m in messages for p in getattr(m, 'parts', [])):
            return ModelResponse(parts=[ToolCallPart('microsoft_learn_microsoft_docs_search', {'query': 'Copilot'})])
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {'features': []})])

    settings = Settings(agent_token=TOKEN)
    toolset = build_registry(settings, overrides={'microsoft_learn': learn}).get('microsoft_learn')
    assert toolset is not None

    async def run() -> FeaturesDraft:
        async with toolset:
            result = await FeaturesAgent(FunctionModel(model)).ask(FEATURES_PROMPT, deps=None, toolsets=[toolset])
            return result.output

    assert asyncio.run(run()).features == []
    assert seen[0] == {'microsoft_learn_microsoft_docs_search'}
