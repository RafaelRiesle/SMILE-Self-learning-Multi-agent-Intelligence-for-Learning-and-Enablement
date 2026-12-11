import re
from pathlib import Path

from agent_service.settings import Settings

COMPOSE_FILE = Path(__file__).resolve().parents[2] / 'docker-compose.yaml'


def test_compose_model_fallback_matches_settings_default() -> None:
    """Docker Compose and the agent settings fall back to the same model."""
    match = re.search(r'SMILE_MODEL: \$\{SMILE_MODEL:-([^}]+)\}', COMPOSE_FILE.read_text(encoding='utf-8'))

    assert match is not None
    assert match.group(1) == Settings.model_fields['model'].default


def test_settings_default_model_is_deepseek_chat() -> None:
    """The cheaper DeepSeek model is the default when SMILE_MODEL is not set."""
    assert Settings.model_fields['model'].default == 'deepseek:deepseek-chat'
