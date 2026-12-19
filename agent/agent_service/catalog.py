"""Service catalog: every data source the agent can connect, described once (ADR 0005)."""

from dataclasses import dataclass, field
from typing import Literal

from .schemas import ServiceCategory, ServiceId

ServiceKind = Literal['mcp']


@dataclass(frozen=True)
class AuthSettings:
    """Name the Settings fields that hold a service's API key, its header and the header prefix."""

    key_setting: str
    header_setting: str
    prefix_setting: str


@dataclass(frozen=True)
class ServiceSpec:
    """Describe one data source: labels, ADR 0003 category, where its URL comes from and its read-only rules."""

    id: ServiceId
    name: str  # shown in the frontend
    reads: str  # one German line for the frontend: what smile reads from this source
    llm_label: str  # fixed text for the agent's instructions
    category: ServiceCategory
    url_setting: str  # Settings field with the server URL; the service is available only when it is set
    kind: ServiceKind = 'mcp'
    auth: AuthSettings | None = None
    namespaced: bool = False  # tool names already start with the service name, so no prefix
    server_instructions: bool = False  # trusted server whose own instructions the agent gets
    # Only for public sources that cannot change anything: all tools pass without readOnlyHint.
    read_only_service: bool = False
    # Tools without readOnlyHint that are proven not to change anything (name without prefix).
    read_only_allowlist: frozenset[str] = field(default_factory=frozenset)


SERVICE_CATALOG: tuple[ServiceSpec, ...] = (
    ServiceSpec(
        id='confluence',
        name='Confluence',
        reads='Seiten in freigegebenen Bereichen',
        llm_label='Confluence (Seiten, nur lesen)',
        category='work_data',
        url_setting='mcp_confluence',
    ),
    ServiceSpec(
        id='jira',
        name='Jira',
        reads='Tickets aus deinen Projekten',
        llm_label='Jira (Tickets, nur lesen)',
        category='work_data',
        url_setting='mcp_jira',
    ),
    ServiceSpec(
        id='artificial_analysis',
        name='Artificial Analysis',
        reads='Öffentliche Modellbewertungen',
        llm_label='Artificial Analysis (Modellbewertungen)',
        category='public',
        url_setting='mcp_artificial_analysis',
        auth=AuthSettings(
            key_setting='mcp_artificial_analysis_api_key',
            header_setting='mcp_artificial_analysis_auth_header',
            prefix_setting='mcp_artificial_analysis_auth_prefix',
        ),
        namespaced=True,
        server_instructions=True,
        read_only_service=True,
    ),
    ServiceSpec(
        id='microsoft_learn',
        name='Microsoft Learn',
        reads='Öffentliche Dokumentation',
        llm_label='Microsoft Learn (offizielle Microsoft-Doku, nur lesen)',
        category='public',
        url_setting='mcp_microsoft_learn',
    ),
    ServiceSpec(
        id='microsoft_roadmap',
        name='Microsoft Roadmap & Azure Updates',
        reads='Öffentliche Ankündigungen',
        llm_label='Microsoft Roadmap & Azure Updates (geplante Microsoft-365-Funktionen, Azure-Neuerungen, nur lesen)',
        category='public',
        url_setting='mcp_microsoft_roadmap',
        # The server marks no tool readOnlyHint; these four only read public release posts (probed 2026-12-11).
        read_only_allowlist=frozenset(
            {'get_recent_m365_roadmaps', 'get_m365_roadmap_by_id', 'get_recent_azure_updates', 'get_azure_update_by_id'}
        ),
    ),
    ServiceSpec(
        id='openai_docs',
        name='OpenAI Docs',
        reads='Öffentliche Dokumentation',
        llm_label='OpenAI Docs (offizielle OpenAI-Doku und API-Referenz, nur lesen)',
        category='public',
        url_setting='mcp_openai_docs',
    ),
    ServiceSpec(
        id='claude_docs',
        name='Claude Docs',
        reads='Öffentliche Dokumentation',
        llm_label='Claude Docs (offizielle Claude-Doku und API-Referenz, nur lesen)',
        category='public',
        url_setting='mcp_claude_docs',
    ),
    ServiceSpec(
        id='outlook',
        name='Outlook',
        reads='Betreff und Inhalt freigegebener Nachrichten',
        llm_label='Outlook (E-Mails, nur lesen)',
        category='work_data',
        url_setting='mcp_outlook',
    ),
    ServiceSpec(
        id='calendar',
        name='Kalender',
        reads='Titel, Zeit und Beschreibung freigegebener Termine',
        llm_label='Kalender (Termine, nur lesen)',
        category='work_data',
        url_setting='mcp_calendar',
    ),
)
