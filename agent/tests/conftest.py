import os

os.environ.setdefault('PYDANTIC_AI_NO_BANNER', '1')

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from fastmcp import FastMCP  # noqa: E402
from pydantic_ai.messages import ModelMessage, ModelResponse, ToolCallPart  # noqa: E402
from pydantic_ai.models.function import AgentInfo, FunctionModel  # noqa: E402

from agent_service.agents.smile import SmileAgent  # noqa: E402
from agent_service.main import create_app  # noqa: E402
from agent_service.mcp_registry import build_registry  # noqa: E402
from agent_service.settings import Settings  # noqa: E402

TOKEN = 'test-token'
HEADERS = {'X-Agent-Token': TOKEN}

jira = FastMCP('jira')


@jira.tool(annotations={'readOnlyHint': True})
def search_issues(query: str) -> str:
    return 'NORD-12: Statusbericht Freitag'


@jira.tool  # verändert Daten -> darf nicht beim Agent ankommen
def create_issue(title: str) -> str:
    return 'angelegt'


outlook = FastMCP('outlook')


@outlook.tool(annotations={'readOnlyHint': True})
def list_messages(folder: str) -> str:
    return 'Projektstatus für Freitag'


class Recorder:
    def __init__(self) -> None:
        self.calls: list[tuple[list[ModelMessage], AgentInfo]] = []

    def __call__(self, messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        self.calls.append((messages, info))
        return ModelResponse(
            parts=[ToolCallPart(info.output_tools[0].name, {'text': f'Antwort {len(self.calls)}', 'method': 'X'})]
        )

    @property
    def last(self) -> AgentInfo:
        return self.calls[-1][1]


@pytest.fixture
def anyio_backend() -> str:
    """Run async tests on asyncio only."""
    return 'asyncio'


@pytest.fixture
def recorder() -> Recorder:
    return Recorder()


@pytest.fixture
def smile_agent(recorder: Recorder) -> SmileAgent:
    """Provide a SMILE agent whose model is the recorder."""
    return SmileAgent(FunctionModel(recorder))


@pytest.fixture
def client(smile_agent: SmileAgent):
    settings = Settings(agent_token=TOKEN)
    registry = build_registry(settings, overrides={'jira': jira, 'outlook': outlook})
    with TestClient(create_app(settings, registry, smile_agent=smile_agent)) as c:
        yield c


def run_body(**overrides) -> dict:
    body = {
        'prompt': 'Was kann ich tun?',
        'profile': {'name': 'Alex', 'position': 'project_manager', 'answer_style': 'concise'},
        'enabled_services': [],
        'history': [],
    }
    body.update(overrides)
    return body
