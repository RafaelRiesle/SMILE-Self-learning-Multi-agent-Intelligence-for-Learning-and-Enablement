"""Konfiguration aus Umgebungsvariablen (Präfix SMILE_), siehe .env.example."""

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

# .env liegt im Projektordner – unabhängig davon, aus welchem Ordner gestartet wird
ENV_FILE = Path(__file__).resolve().parent.parent / '.env'

# Lädt die .env in die Umgebungsvariablen. Gesetzte Variablen (z. B. aus docker-compose) haben Vorrang.
load_dotenv(ENV_FILE, override=False)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix='SMILE_', env_file=ENV_FILE, extra='ignore')

    database_url: str = 'postgresql+asyncpg://smile:smile@localhost:5432/smile'

    session_days: int = 30
    cookie_name: str = 'smile_session'
    cookie_secure: bool = False
    timezone: str = 'Europe/Berlin'

    # Erlaubte Frontend-Origins für die Origin-Prüfung (CSRF-Schutz), kommagetrennt
    cors_origins: str = 'http://localhost:5173'

    # Agent-Service (eigener Container, siehe agent/)
    agent_url: str = 'http://localhost:8001'
    agent_token: str = 'dev-agent-token'
    agent_timeout: float = 120.0

    # Home-Überblick (Artificial Analysis): so lange gilt ein gespeicherter Stand als aktuell
    insights_ttl_hours: float = 24
    # nach einem Fehlschlag frühestens nach so vielen Minuten erneut versuchen
    insights_retry_minutes: float = 10
    # Ein Überblick braucht mehrere Tool-Aufrufe – daher länger als ein Chat-Run
    insights_timeout: float = 300.0
    # Beim Start sofort im Hintergrund abrufen, wenn kein aktueller Stand gespeichert ist
    insights_refresh_on_startup: bool = True

    @property
    def allowed_origins(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(',') if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
