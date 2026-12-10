"""Tests for the service providers in agent_service/providers.py and the registry built from the catalog."""

from dataclasses import replace

import pytest
from fastmcp import FastMCP
from pydantic_ai import Agent
from pydantic_ai.messages import ModelMessage, ModelResponse, TextPart
from pydantic_ai.models.function import AgentInfo, FunctionModel
from pydantic_ai.toolsets import AbstractToolset

from agent_service.catalog import SERVICE_CATALOG, ServiceSpec
from agent_service.mcp_registry import build_registry
from agent_service.providers import PROVIDERS, McpProvider
from agent_service.schemas import ServiceId
from agent_service.settings import Settings

pytestmark = pytest.mark.anyio

server = FastMCP('demo')


@server.tool(annotations={'readOnlyHint': True})
def search_issues(query: str) -> str:
    return 'NORD-12'


@server.tool  # no readOnlyHint: must not reach the agent while read-only mode is on
def create_issue(title: str) -> str:
    return 'angelegt'


@server.tool  # no readOnlyHint, but harmless: only passes when it is on the allowlist
def count_issues() -> int:
    return 1


def spec(service_id: ServiceId) -> ServiceSpec:
    """Return the catalog entry of one service."""
    return next(s for s in SERVICE_CATALOG if s.id == service_id)


async def tool_names(toolset: AbstractToolset) -> set[str]:
    """Return the tool names a model would be offered for this toolset."""
    seen: set[str] = set()

    def fake_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        seen.update(t.name for t in info.function_tools)
        return ModelResponse(parts=[TextPart('ok')])

    await Agent(FunctionModel(fake_model)).run('Tools auflisten', toolsets=[toolset])
    return seen


def test_every_catalog_kind_has_a_provider() -> None:
    assert {s.kind for s in SERVICE_CATALOG} <= set(PROVIDERS)


async def test_mcp_provider_prefixes_unless_namespaced() -> None:
    provider = McpProvider()
    prefixed = await tool_names(provider.build(spec('jira'), server, read_only=False))
    plain = await tool_names(provider.build(spec('artificial_analysis'), server, read_only=False))
    assert prefixed == {'jira_search_issues', 'jira_create_issue', 'jira_count_issues'}
    assert plain == {'search_issues', 'create_issue', 'count_issues'}


async def test_mcp_provider_hides_tool_without_read_only_hint() -> None:
    names = await tool_names(McpProvider().build(spec('jira'), server, read_only=True))
    assert names == {'jira_search_issues'}


async def test_mcp_provider_allowlist_lets_listed_tool_through() -> None:
    allowed = replace(spec('jira'), read_only_allowlist=frozenset({'count_issues'}))
    names = await tool_names(McpProvider().build(allowed, server, read_only=True))
    assert names == {'jira_search_issues', 'jira_count_issues'}


async def test_mcp_provider_read_only_service_keeps_all_tools() -> None:
    names = await tool_names(McpProvider().build(spec('artificial_analysis'), server, read_only=True))
    assert names == {'search_issues', 'create_issue', 'count_issues'}


def test_build_registry_skips_service_without_url() -> None:
    settings = Settings(
        mcp_artificial_analysis=None,
        mcp_outlook=None,
        mcp_calendar=None,
        mcp_jira='http://mcp-jira:9001/mcp',
        mcp_confluence='http://mcp-confluence:9002/mcp',
    )
    assert build_registry(settings).available == ['confluence', 'jira']
