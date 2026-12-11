"""Konfiguration des Agent-Service (Präfix SMILE_)."""

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

from .catalog import SERVICE_CATALOG
from .schemas import ServiceId

ENV_FILE = Path(__file__).resolve().parent.parent / '.env'


load_dotenv(ENV_FILE, override=False)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix='SMILE_', env_file=ENV_FILE, extra='ignore')

    model: str = 'deepseek:deepseek-chat'

    # Nur wer dieses Token kennt (das Backend), darf den Agent aufrufen
    agent_token: str = 'dev-agent-token'

    mcp_artificial_analysis: str | None = None
    mcp_microsoft_learn: str | None = None
    mcp_microsoft_roadmap: str | None = None
    mcp_openai_docs: str | None = None
    mcp_claude_docs: str | None = None
    mcp_outlook: str | None = None
    mcp_calendar: str | None = None
    mcp_jira: str | None = None
    mcp_confluence: str | None = None
    mcp_read_only: bool = True

    # Artificial Analysis (gehostetes MCP mit API-Key). Header-Name und ggf. Präfix laut AA-Doku eintragen,
    # z. B. Header "x-api-key" ohne Präfix oder Header "Authorization" mit Präfix "Bearer ".
    mcp_artificial_analysis_api_key: str | None = None
    mcp_artificial_analysis_auth_header: str = 'x-api-key'
    mcp_artificial_analysis_auth_prefix: str = ''

    # Modell für den Home-Überblick (leer = SMILE_MODEL)
    insights_model: str | None = None

    def mcp_targets(self) -> dict[ServiceId, str]:
        """Return the server URL of every catalog service whose URL setting is filled."""
        targets = {spec.id: getattr(self, spec.url_setting) for spec in SERVICE_CATALOG}
        return {sid: target for sid, target in targets.items() if target}


def mcp_headers(settings: Settings) -> dict[ServiceId, dict[str, str]]:
    """Return the HTTP headers (e.g. API key) per catalog service that has a key set."""
    headers: dict[ServiceId, dict[str, str]] = {}
    for spec in SERVICE_CATALOG:
        if spec.auth and (key := getattr(settings, spec.auth.key_setting)):
            prefix = getattr(settings, spec.auth.prefix_setting)
            headers[spec.id] = {getattr(settings, spec.auth.header_setting): prefix + key}
    return headers


@lru_cache
def get_settings() -> Settings:
    return Settings()
