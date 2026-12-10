"""
MCP-Anbindungen: welche Dienste gibt es, und welche Toolsets bekommt ein Agent-Run?

- Alle konfigurierten MCP-Server werden EINMAL beim Start angelegt (und in main.py verbunden).
- Pro Anfrage wählt `toolsets_for()` nur die Server aus, die die Nutzer:in im Frontend
  eingeschaltet hat (Toggle-Switches unter „Verbundene Services").
- Das Frontend kann nur IDs schicken – URLs/Befehle kommen ausschließlich aus der Konfiguration.
"""

from dataclasses import dataclass, field

from pydantic_ai.mcp import MCPToolsetClient
from pydantic_ai.toolsets import AbstractToolset

from .catalog import SERVICE_CATALOG, ServiceSpec
from .providers import PROVIDERS
from .schemas import ServiceCategory, ServiceId
from .settings import Settings, mcp_headers

# Everything below is derived from the service catalog (catalog.py); change a service there, not here.
SERVICES: dict[ServiceId, ServiceSpec] = {spec.id: spec for spec in SERVICE_CATALOG}
SERVICE_NAMES: dict[ServiceId, str] = {spec.id: spec.name for spec in SERVICE_CATALOG}
SERVICE_CATEGORIES: dict[ServiceId, ServiceCategory] = {spec.id: spec.category for spec in SERVICE_CATALOG}
NAMESPACED_SERVICES: set[ServiceId] = {spec.id for spec in SERVICE_CATALOG if spec.namespaced}
SERVER_INSTRUCTIONS_SERVICES: set[ServiceId] = {spec.id for spec in SERVICE_CATALOG if spec.server_instructions}
READ_ONLY_SERVICES: set[ServiceId] = {spec.id for spec in SERVICE_CATALOG if spec.read_only_service}
READ_ONLY_ALLOWLIST: dict[ServiceId, set[str]] = {
    spec.id: set(spec.read_only_allowlist) for spec in SERVICE_CATALOG if spec.read_only_allowlist
}


@dataclass
class McpRegistry:
    toolsets: dict[ServiceId, AbstractToolset] = field(default_factory=dict)

    @property
    def available(self) -> list[ServiceId]:
        return list(self.toolsets)

    def get(self, service_id: ServiceId) -> AbstractToolset | None:
        """Toolset eines Dienstes oder None, wenn nicht konfiguriert bzw. nicht erreichbar."""
        return self.toolsets.get(service_id)

    def mark_unavailable(self, service_id: ServiceId) -> None:
        self.toolsets.pop(service_id, None)

    def active_services(self, requested: list[ServiceId]) -> list[ServiceId]:
        """Eingeschaltet UND im Backend verfügbar – Reihenfolge stabil, Duplikate entfernt."""
        return [sid for sid in dict.fromkeys(requested) if sid in self.toolsets]

    def toolsets_for(self, requested: list[ServiceId]) -> list[AbstractToolset]:
        return [self.toolsets[sid] for sid in self.active_services(requested)]


def build_toolset(
    service_id: ServiceId, target: MCPToolsetClient, *, read_only: bool, headers: dict[str, str] | None = None
) -> AbstractToolset:
    """Build the toolset of one catalog service with the provider for its kind."""
    spec = SERVICES[service_id]
    return PROVIDERS[spec.kind].build(spec, target, read_only=read_only, headers=headers)


def build_registry(settings: Settings, overrides: dict[ServiceId, MCPToolsetClient] | None = None) -> McpRegistry:
    """Build one toolset per catalog service that has a target; overrides replace the targets in tests."""
    targets = overrides if overrides is not None else settings.mcp_targets()
    headers = mcp_headers(settings) if overrides is None else {}
    return McpRegistry(
        toolsets={
            spec.id: build_toolset(
                spec.id, targets[spec.id], read_only=settings.mcp_read_only, headers=headers.get(spec.id)
            )
            for spec in SERVICE_CATALOG
            if spec.id in targets
        }
    )
