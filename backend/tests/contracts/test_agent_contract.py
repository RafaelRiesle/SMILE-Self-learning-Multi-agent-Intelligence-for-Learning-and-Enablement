"""Contract test: FakeAgent and the real AgentClient match the agent contract (agent/agent_service/schemas.py).

The agent's schemas.py and insights.py are loaded from their file paths, so no agent package or dependency
is needed. No DB, no network: AgentClient talks to FakeAgent through httpx.MockTransport.
"""

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest
from pydantic import BaseModel

from app.agent_client import AgentBriefing, AgentBriefingItem, AgentClient, AgentError, AgentProfile
from app.catalog import CatalogEntry
from app.schemas import ServiceId
from tests.conftest import FakeAgent
from tests.contracts.readers import REPO_ROOT, DictKeyReader, ModuleLoader, ResultKeyReader, ShapeChecker

AGENT_DIR = REPO_ROOT / 'agent' / 'agent_service'
CHAT_ROUTER = REPO_ROOT / 'backend' / 'app' / 'routers' / 'chat.py'
SAMPLE_PROFILE = {
    'name': 'Alex',
    'position': 'project_manager',
    'answer_style': 'concise',
    'update_day': 'monday',
    'ai_experience': 'beginner',
}


@dataclass(frozen=True)
class AgentContract:
    """The agent's request and response models, loaded from the agent's source files."""

    run_request: type[BaseModel]
    run_response: type[BaseModel]
    user_profile: type[BaseModel]
    service_info: type[BaseModel]
    insights_result: type[BaseModel]
    briefing_request: type[BaseModel]
    briefing_response: type[BaseModel]
    briefing_item: type[BaseModel]
    briefing: type[BaseModel]


@pytest.fixture(scope='module')
def contract() -> AgentContract:
    loader = ModuleLoader()
    schemas = loader.load(AGENT_DIR / 'schemas.py')
    insights = loader.load(AGENT_DIR / 'insights.py')
    return AgentContract(
        run_request=loader.model(schemas, 'RunRequest'),
        run_response=loader.model(schemas, 'RunResponse'),
        user_profile=loader.model(schemas, 'UserProfile'),
        service_info=loader.model(schemas, 'ServiceInfo'),
        insights_result=loader.model(insights, 'InsightsResult'),
        briefing_request=loader.model(schemas, 'BriefingRequest'),
        briefing_response=loader.model(schemas, 'BriefingResponse'),
        briefing_item=loader.model(schemas, 'BriefingItem'),
        briefing=loader.model(schemas, 'Briefing'),
    )


def _through_client(fake: FakeAgent, call: Callable[[AgentClient], Awaitable[Any]]) -> Any:  # Any: agent JSON
    """Run one AgentClient call against FakeAgent and return its result."""

    async def run() -> Any:  # Any: agent JSON
        client = AgentClient('http://agent', 'test-token', 5.0, transport=httpx.MockTransport(fake.handler))
        try:
            return await call(client)
        finally:
            await client.aclose()

    return asyncio.run(run())


def _chat_profile() -> dict[str, str | None]:
    """Build a profile with exactly the keys routers/chat.py sends to the agent."""
    keys = DictKeyReader(CHAT_ROUTER).read_local('profile')
    return {v.value: SAMPLE_PROFILE.get(v.value) for v in keys.values}


def _run(fake: FakeAgent) -> Any:  # Any: agent JSON
    """Send one chat run through the real AgentClient, like routers/chat.py does."""
    services: list[ServiceId] = ['jira', 'confluence']
    history = [{'kind': 'request', 'parts': []}]
    return _through_client(
        fake, lambda c: c.run(prompt='Hallo', profile=_chat_profile(), enabled_services=services, history=history)
    )


def test_fake_agent_run_response_matches_run_response(contract: AgentContract) -> None:
    assert ShapeChecker().problems(contract.run_response, _run(FakeAgent())) == []


def test_agent_client_run_body_matches_run_request(contract: AgentContract) -> None:
    fake = FakeAgent()
    _run(fake)
    assert ShapeChecker().problems(contract.run_request, fake.last) == []


def test_fake_agent_services_match_service_info(contract: AgentContract) -> None:
    items = _through_client(FakeAgent(), lambda c: c.services())
    assert items, 'FakeAgent returned no services'
    assert [p for item in items for p in ShapeChecker().problems(contract.service_info, item)] == []


def test_catalog_entry_fields_match_service_info(contract: AgentContract) -> None:
    # app/catalog.py parses GET /services into CatalogEntry instead of reading keys by hand.
    assert set(CatalogEntry.model_fields) == set(contract.service_info.model_fields)


def test_fake_agent_insights_match_insights_result(contract: AgentContract) -> None:
    result = _through_client(FakeAgent(), lambda c: c.insights())
    assert ShapeChecker().problems(contract.insights_result, result) == []


SAMPLE_BRIEFING_ITEMS = [
    AgentBriefingItem(
        item_id='AAMkAGI2THVSAAA=',
        source='outlook',
        subject='Angebot bis Freitag',
        sender='Kim Muster',
        occurred_at=datetime(2026, 12, 18, 9, 30, tzinfo=UTC),
        preview='Kannst du mir das Angebot bis Freitag schicken?',
    )
]


def _briefings(fake: FakeAgent) -> list[AgentBriefing]:
    """Ask for briefings through the real AgentClient, like the BriefingWatcher does."""
    profile = AgentProfile.model_validate(SAMPLE_PROFILE)
    return _through_client(fake, lambda c: c.briefings(profile=profile, items=SAMPLE_BRIEFING_ITEMS))


def test_fake_agent_briefings_match_briefing_response(contract: AgentContract) -> None:
    result = {'briefings': [b.model_dump(mode='json') for b in _briefings(FakeAgent())]}
    assert result['briefings'], 'FakeAgent returned no briefings'
    assert ShapeChecker().problems(contract.briefing_response, result) == []


def test_agent_client_briefings_body_matches_briefing_request(contract: AgentContract) -> None:
    fake = FakeAgent()
    _briefings(fake)
    assert ShapeChecker().problems(contract.briefing_request, fake.last) == []


@pytest.mark.parametrize(
    ('backend_model', 'agent_model'),
    [(AgentBriefingItem, 'briefing_item'), (AgentBriefing, 'briefing'), (AgentProfile, 'user_profile')],
    ids=['BriefingItem', 'Briefing', 'UserProfile'],
)
def test_agent_client_briefing_models_match_agent_fields(
    contract: AgentContract, backend_model: type[BaseModel], agent_model: str
) -> None:
    assert set(backend_model.model_fields) == set(getattr(contract, agent_model).model_fields)


def test_agent_client_briefings_unexpected_answer_raises_agent_error() -> None:
    fake = FakeAgent()
    fake._briefing = staticmethod(lambda item: {'item_id': item['item_id']})  # summary and recommendation missing
    with pytest.raises(AgentError):
        _briefings(fake)


# Where the backend reads agent JSON: file in backend/app/, variable holding the answer, agent model.
AGENT_READS = [
    ('routers/chat.py', 'result', 'run_response'),
    ('insights.py', 'data', 'insights_result'),
]


@pytest.mark.parametrize(('file', 'variable', 'model_name'), AGENT_READS, ids=[r[0] for r in AGENT_READS])
def test_backend_reads_only_agent_contract_keys(
    contract: AgentContract, file: str, variable: str, model_name: str
) -> None:
    keys = ResultKeyReader(REPO_ROOT / 'backend' / 'app' / file).read(variable)
    assert keys, f'no {variable}[...] reads found in backend/app/{file}; the reader may no longer fit the file'
    model: type[BaseModel] = getattr(contract, model_name)
    fields = model.model_fields
    unknown = [f'{k.value!r} ({k.where}) is not a {model.__name__} field' for k in keys if k.value not in fields]
    assert unknown == []


def test_chat_router_profile_keys_match_user_profile(contract: AgentContract) -> None:
    profile = DictKeyReader(CHAT_ROUTER).read_local('profile')
    sent = {v.value for v in profile.values}
    fields = set(contract.user_profile.model_fields)
    problems = [f'{v.value!r} ({v.where}) is not a UserProfile field' for v in profile.values if v.value not in fields]
    problems += [f'UserProfile field {f!r} is not sent in {profile.where}' for f in sorted(fields - sent)]
    assert problems == []
