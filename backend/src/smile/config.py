from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")

    llm_model: str = "deepseek:deepseek-chat"
    llm_temperature: float = 0.2
    llm_max_tokens: int = 400

    mcp_jira_url: str = "http://localhost:9000/mcp"
    jira_project_key: str = "AGALL"
    jira_board_id: int = 67


@lru_cache
def get_settings() -> Settings:
    return Settings()
