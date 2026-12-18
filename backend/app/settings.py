"""Konfiguration aus Umgebungsvariablen (Präfix SMILE_), siehe .env.example."""

from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import SecretStr, field_validator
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

    # Public address of the app; links in mails (invitation, password reset) are built from it.
    public_url: str = 'http://localhost:5173'

    # Mail sending (ADR 0004): Brevo in production, Mailpit locally and on staging.
    # Defaults point to a local Mailpit, so a missing configuration never sends a real mail.
    smtp_host: str = 'localhost'
    smtp_port: int = 1025
    smtp_user: str = ''
    # SecretStr keeps the password out of repr() and logs; read it only with get_secret_value().
    smtp_password: SecretStr = SecretStr('')
    smtp_starttls: bool = False
    smtp_timeout: float = 10.0
    mail_from: str = 'smile <noreply@smile-team.online>'
    # Email domains admins may invite (comma-separated); empty means nobody can be invited.
    invite_domains: str = ''

    # Microsoft Graph for briefings on new mails and appointments (ADR 0006). Empty values switch the feature off.
    ms_client_id: str = ''
    ms_client_secret: SecretStr = SecretStr('')
    # Fernet key that encrypts the stored refresh tokens; changing it means everyone has to connect again.
    ms_token_key: SecretStr = SecretStr('')
    # Personal Microsoft accounts (outlook.com) only use the 'consumers' tenant.
    ms_authority: str = 'https://login.microsoftonline.com/consumers'
    graph_url: str = 'https://graph.microsoft.com/v1.0'
    briefing_interval_minutes: float = 5
    # Start the background check with the app; tests call BriefingWatcher.check_all() themselves.
    briefing_watch_on_startup: bool = True

    @field_validator('public_url')
    @classmethod
    def strip_trailing_slash(cls, v: str) -> str:
        """Drop a trailing slash so links can be built as f'{public_url}/path'."""
        return v.rstrip('/')

    @property
    def invite_domain_list(self) -> list[str]:
        """Return the allowed invitation domains, lowercased and without blanks."""
        return [d.strip().lower() for d in self.invite_domains.split(',') if d.strip()]

    @property
    def microsoft_configured(self) -> bool:
        """Return True if client id, client secret and token key are set, so people can connect Microsoft."""
        return bool(
            self.ms_client_id and self.ms_client_secret.get_secret_value() and self.ms_token_key.get_secret_value()
        )

    @property
    def allowed_origins(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(',') if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
