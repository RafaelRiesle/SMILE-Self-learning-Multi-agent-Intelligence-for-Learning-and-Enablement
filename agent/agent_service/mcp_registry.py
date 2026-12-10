"""
MCP-Anbindungen: welche Dienste gibt es, und welche Toolsets bekommt ein Agent-Run?

- Alle konfigurierten MCP-Server werden EINMAL beim Start angelegt (und in main.py verbunden).
- Pro Anfrage wählt `toolsets_for()` nur die Server aus, die die Nutzer:in im Frontend
  eingeschaltet hat (Toggle-Switches unter „Verbundene Services").
- Das Frontend kann nur IDs schicken – URLs/Befehle kommen ausschließlich aus der Konfiguration.
"""

from dataclasses import dataclass, field

from pydantic_ai.mcp import MCPToolset
from pydantic_ai.tools import ToolDefinition
from pydantic_ai.toolsets import AbstractToolset

from .schemas import ServiceCategory, ServiceId
from .settings import Settings, mcp_headers

SERVICE_NAMES: dict[ServiceId, str] = {
    'confluence': 'Confluence',
    'jira': 'Jira',
    'artificial_analysis': 'Artificial Analysis',
    'outlook': 'Outlook',
    'calendar': 'Kalender',
}

# ADR 0003 category per service until the service catalog replaces both dicts (AGALL-126, ADR 0005).
# Must match WORK_DATA_SERVICES in backend/app/schemas.py (checked by the contract tests).
SERVICE_CATEGORIES: dict[ServiceId, ServiceCategory] = {
    'confluence': 'work_data',
    'jira': 'work_data',
    'artificial_analysis': 'public',
    'outlook': 'work_data',
    'calendar': 'work_data',
}

# Server, deren Tools schon mit dem Dienstnamen beginnen: kein zweites Präfix
NAMESPACED_SERVICES: set[ServiceId] = {'artificial_analysis'}

# Vertrauenswürdige Server, deren eigene Anleitung der Agent bekommen soll
SERVER_INSTRUCTIONS_SERVICES: set[ServiceId] = {'artificial_analysis'}

# Dienste, die ausschließlich Daten LESEN können (öffentliche Bewertungsdaten, kein Konto, nichts zu ändern).
# Ihre Tools sind auch ohne readOnlyHint-Annotation erlaubt – sonst bliebe der Agent ohne Tools,
# wenn der Server die Annotation nicht setzt.
READ_ONLY_SERVICES: set[ServiceId] = {'artificial_analysis'}

# Tools, die trotz fehlender readOnlyHint-Annotation erlaubt sind (Name ohne Präfix).
# Nur eintragen, was nachweislich nichts verändert.
READ_ONLY_ALLOWLIST: dict[ServiceId, set[str]] = {
    # 'jira': {'search_issues', 'get_issue'},
}


def _is_read_only(service_id: ServiceId, tool_def: ToolDefinition) -> bool:
    """Lässt nur Tools durch, die der MCP-Server als readOnly markiert (oder die auf der Allowlist stehen)."""
    if service_id in READ_ONLY_SERVICES:
        return True
    annotations = (tool_def.metadata or {}).get('annotations') or {}
    if annotations.get('readOnlyHint') is True:
        return True
    original_name = tool_def.name.removeprefix(f'{service_id}_')
    return original_name in READ_ONLY_ALLOWLIST.get(service_id, set())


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
    service_id: ServiceId, target, *, read_only: bool, headers: dict[str, str] | None = None
) -> AbstractToolset:
    """
    `target` ist alles, was MCPToolset versteht: URL (Streamable HTTP), Pfad zu einem
    stdio-Server-Skript oder (in Tests) eine FastMCP-Instanz.

    `headers` werden bei jeder Anfrage an den MCP-Server mitgeschickt (z. B. API-Key von
    Artificial Analysis). Für Zugriffe im Namen der jeweiligen Nutzer:in (z. B. Outlook mit deren
    Token) kann stattdessen `headers=lambda ctx: {...}` gesetzt werden – PydanticAI öffnet dann
    pro Run eine eigene MCP-Sitzung.
    """
    toolset: AbstractToolset = MCPToolset(
        target,
        id=service_id,
        headers=headers or None,
        include_instructions=service_id in SERVER_INSTRUCTIONS_SERVICES,
    )
    if service_id not in NAMESPACED_SERVICES:
        toolset = toolset.prefixed(service_id)
    if read_only:
        toolset = toolset.filtered(lambda ctx, tool_def, sid=service_id: _is_read_only(sid, tool_def))
    return toolset


def build_registry(settings: Settings, overrides: dict[ServiceId, object] | None = None) -> McpRegistry:
    """overrides: Dienst-ID -> Ziel (für Tests, z. B. In-Process-FastMCP-Server)."""
    targets = overrides if overrides is not None else settings.mcp_targets()
    headers = mcp_headers(settings) if overrides is None else {}
    return McpRegistry(
        toolsets={
            sid: build_toolset(sid, target, read_only=settings.mcp_read_only, headers=headers.get(sid))
            for sid, target in targets.items()
        }
    )
