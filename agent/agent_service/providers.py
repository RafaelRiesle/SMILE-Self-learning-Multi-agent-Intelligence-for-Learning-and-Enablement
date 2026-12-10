"""Service providers: turn one catalog entry into the toolset the agent gets (ADR 0005)."""

from abc import ABC, abstractmethod

from pydantic_ai.mcp import MCPToolset, MCPToolsetClient
from pydantic_ai.tools import ToolDefinition
from pydantic_ai.toolsets import AbstractToolset

from .catalog import ServiceKind, ServiceSpec


def is_read_only(spec: ServiceSpec, tool_def: ToolDefinition) -> bool:
    """Let a tool pass only if its server marks it readOnly, it is allowlisted or the whole service is read-only."""
    if spec.read_only_service:
        return True
    annotations = (tool_def.metadata or {}).get('annotations') or {}
    if annotations.get('readOnlyHint') is True:
        return True
    return tool_def.name.removeprefix(f'{spec.id}_') in spec.read_only_allowlist


class ServiceProvider(ABC):
    """Build the toolset for one kind of data source; holds no user state."""

    @abstractmethod
    def build(
        self, spec: ServiceSpec, target: MCPToolsetClient, *, read_only: bool, headers: dict[str, str] | None = None
    ) -> AbstractToolset:
        """Return the toolset for `spec`, reached at `target`."""


class McpProvider(ServiceProvider):
    """Connect an MCP server: prefix its tools and apply the read-only filter."""

    def build(
        self, spec: ServiceSpec, target: MCPToolsetClient, *, read_only: bool, headers: dict[str, str] | None = None
    ) -> AbstractToolset:
        """Return the MCP toolset for `spec`; `target` is a URL, a stdio script or (in tests) a FastMCP server."""
        # Headers go with every request (e.g. an API key). For calls on behalf of a user (e.g. Outlook with their
        # token) pass `headers=lambda ctx: {...}` instead; Pydantic AI then opens one MCP session per run.
        toolset: AbstractToolset = MCPToolset(
            target, id=spec.id, headers=headers or None, include_instructions=spec.server_instructions
        )
        if not spec.namespaced:
            toolset = toolset.prefixed(spec.id)
        if read_only:
            toolset = toolset.filtered(lambda ctx, tool_def: is_read_only(spec, tool_def))
        return toolset


PROVIDERS: dict[ServiceKind, ServiceProvider] = {'mcp': McpProvider()}
