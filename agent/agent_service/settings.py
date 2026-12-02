"""Konfiguration des Agent-Service (Präfix SMILE_)."""

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

from .schemas import ServiceId

ENV_FILE = Path(__file__).resolve().parent.parent / '.env'


load_dotenv(ENV_FILE, override=False)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix='SMILE_', env_file=ENV_FILE, extra='ignore')

    model: str = 'deepseek:deepseek-chat'

    # Nur wer dieses Token kennt (das Backend), darf den Agent aufrufen
    agent_token: str = 'dev-agent-token'

    mcp_artificial_analysis: str | None = None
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
        targets: dict[ServiceId, str | None] = {
            'artificial_analysis': self.mcp_artificial_analysis,
            'outlook': self.mcp_outlook,
            'calendar': self.mcp_calendar,
            'jira': self.mcp_jira,
            'confluence': self.mcp_confluence,
        }
        return {sid: target for sid, target in targets.items() if target}


def mcp_headers(settings: Settings) -> dict[ServiceId, dict[str, str]]:
    """Dienst-ID -> HTTP-Header für den MCP-Server (z. B. API-Key)."""
    headers: dict[ServiceId, dict[str, str]] = {}
    if settings.mcp_artificial_analysis_api_key:
        headers['artificial_analysis'] = {
            settings.mcp_artificial_analysis_auth_header: settings.mcp_artificial_analysis_auth_prefix
            + settings.mcp_artificial_analysis_api_key
        }
    return headers


@lru_cache
def get_settings() -> Settings:
    return Settings()
