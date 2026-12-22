"""Home-Überblick: /insights nutzt das Artificial-Analysis-MCP und liefert ein bereinigtes Ergebnis."""

import asyncio
from collections.abc import Awaitable, Callable
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient
from fastmcp import FastMCP
from pydantic import ValidationError
from pydantic_ai.mcp import MCPToolsetClient
from pydantic_ai.messages import ModelMessage, ModelResponse, ToolCallPart, ToolReturnPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from agent_service.agents.features import FeaturesAgent
from agent_service.agents.insights import InsightsAgent
from agent_service.insights import FeatureItem, FeaturesDraft, InsightsDraft, InsightsResult, sanitize
from agent_service.main import create_app
from agent_service.mcp_registry import build_registry
from agent_service.schemas import ServiceId
from agent_service.settings import Settings, mcp_headers

from .conftest import HEADERS, TOKEN

aa = FastMCP('artificial_analysis')


@aa.tool  # bewusst OHNE readOnlyHint – Artificial Analysis setzt die Annotation evtl. nicht
def artificial_analysis_list_models() -> str:
    return 'DeepSeek V4 Pro · Intelligence Index 71 · https://artificialanalysis.ai/models/deepseek-v4-pro'


def fake_insights_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    names = {t.name for t in info.function_tools}
    assert names == {'artificial_analysis_list_models'}, names  # sichtbar, kein doppeltes Präfix
    if not any(isinstance(p, ToolReturnPart) for m in messages for p in getattr(m, 'parts', [])):
        return ModelResponse(parts=[ToolCallPart('artificial_analysis_list_models', {})])
    pick = {
        'model': 'DeepSeek V4 Pro',
        'description': 'Probier es aus.',
        'url': 'https://artificialanalysis.ai/models/deepseek-v4-pro',
    }
    output = {
        'models': [
            {**pick, 'use_case': 'texts'},
            {**pick, 'use_case': 'texts', 'model': 'Doppelt'},  # zweites Modell je Zweck wird verworfen
            {**pick, 'use_case': 'planning', 'url': 'https://evil.example/x'},  # fremder Link wird entfernt
        ],
        'news': [{'title': 'Neu bewertet', 'description': 'Test.', 'date': '2026-11-27T10:00:00Z'}],
    }
    return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, output)])


def test_insights_uses_artificial_analysis_tools():
    settings = Settings(agent_token=TOKEN)
    registry = build_registry(settings, overrides={'artificial_analysis': aa})
    insights_agent = InsightsAgent(FunctionModel(fake_insights_model))
    with TestClient(create_app(settings, registry, insights_agent=insights_agent)) as client:
        res = client.post('/insights', headers=HEADERS)
    assert res.status_code == 200, res.text
    body = res.json()
    assert [m['use_case'] for m in body['models']] == ['texts', 'planning']
    assert body['models'][0]['model'] == 'DeepSeek V4 Pro'
    assert body['models'][1]['url'] is None
    assert body['news'][0]['date'] == '2026-11-27'


def test_insights_without_artificial_analysis_is_409():
    settings = Settings(agent_token=TOKEN)
    with TestClient(create_app(settings, build_registry(settings, overrides={}))) as client:
        res = client.post('/insights', headers=HEADERS)
    assert res.status_code == 409
    assert 'Artificial Analysis' in res.json()['detail']


def test_api_key_header():
    settings = Settings(
        agent_token=TOKEN,
        mcp_artificial_analysis='https://mcp.example/mcp',
        mcp_artificial_analysis_api_key='aa_123',
        mcp_artificial_analysis_auth_header='Authorization',
        mcp_artificial_analysis_auth_prefix='Bearer ',
    )
    assert mcp_headers(settings) == {'artificial_analysis': {'Authorization': 'Bearer aa_123'}}
    assert build_registry(settings).get('artificial_analysis') is not None


def _draft_with(news: list[dict]) -> InsightsDraft:
    """Build a model draft with one model pick and the given news."""
    model = {'use_case': 'texts', 'model': 'M', 'description': 'D.'}
    return InsightsDraft.model_validate({'models': [model], 'news': news})


def test_model_is_not_asked_for_features_until_a_source_exists():
    seen: list[dict] = []

    def capture(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        seen.append(info.output_tools[0].parameters_json_schema)
        output = {'models': [{'use_case': 'texts', 'model': 'M', 'description': 'D.'}], 'news': []}
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, output)])

    settings = Settings(agent_token=TOKEN)
    registry = build_registry(settings, overrides={'artificial_analysis': aa})
    insights_agent = InsightsAgent(FunctionModel(capture))
    with TestClient(create_app(settings, registry, insights_agent=insights_agent)) as client:
        res = client.post('/insights', headers=HEADERS)
    assert res.status_code == 200, res.text
    assert res.json()['features'] == []
    assert 'features' not in seen[0]['properties']


def test_sanitize_keeps_short_try_prompt_and_drops_long_one():
    news = [
        {'title': 'A', 'description': 'a.', 'try_prompt': 'Fass mir dieses PDF zusammen.'},
        {'title': 'B', 'description': 'b.', 'try_prompt': 'x' * 201},
        {'title': 'C', 'description': 'c.', 'try_prompt': '   '},
    ]
    prompts = [n.try_prompt for n in sanitize(_draft_with(news)).news]
    assert prompts == ['Fass mir dieses PDF zusammen.', None, None]


def test_insights_result_allows_at_most_three_features():
    feature = {'product': 'teams', 'title': 'T', 'benefit': 'B.', 'try_prompt': 'Wie?'}
    with pytest.raises(ValidationError):
        InsightsResult(models=[], news=[], features=[FeatureItem(**feature)] * 4)


learn = FastMCP('microsoft_learn')


@learn.tool(annotations={'readOnlyHint': True})
def microsoft_docs_search(query: str) -> str:
    return 'Copilot in Teams fasst Chats zusammen · https://learn.microsoft.com/microsoft-365-copilot/release-notes'


LEARN_FEATURE = {
    'product': 'teams',
    'title': 'Copilot fasst lange Chats zusammen',
    'benefit': 'Spart dir das Nachlesen.',
    'try_prompt': 'Wie lasse ich mir einen langen Teams-Chat zusammenfassen?',
    'url': 'https://learn.microsoft.com/microsoft-365-copilot/release-notes',
}


def fake_features_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    if not any(isinstance(p, ToolReturnPart) for m in messages for p in getattr(m, 'parts', [])):
        return ModelResponse(parts=[ToolCallPart('microsoft_learn_microsoft_docs_search', {'query': 'Copilot'})])
    return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {'features': [LEARN_FEATURE]})])


def failing_features_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    raise RuntimeError('Microsoft Learn antwortet nicht')


async def slow_features_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    await asyncio.sleep(5)
    return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {'features': [LEARN_FEATURE]})])


FeaturesModel = Callable[[list[ModelMessage], AgentInfo], ModelResponse | Awaitable[ModelResponse]]


def _post_insights(
    overrides: dict[ServiceId, MCPToolsetClient], features_model: FeaturesModel, features_timeout: float = 30.0
) -> dict[str, Any]:  # Any: JSON answer of the endpoint
    """Call POST /insights with fake Artificial Analysis output and the given features model."""
    settings = Settings(agent_token=TOKEN)
    registry = build_registry(settings, overrides=overrides)
    app = create_app(
        settings,
        registry,
        insights_agent=InsightsAgent(FunctionModel(fake_insights_model)),
        features_agent=FeaturesAgent(FunctionModel(features_model), timeout=features_timeout),
    )
    with TestClient(app) as client:
        res = client.post('/insights', headers=HEADERS)
    assert res.status_code == 200, res.text
    return res.json()


def test_insights_returns_features_from_microsoft_learn() -> None:
    body = _post_insights({'artificial_analysis': aa, 'microsoft_learn': learn}, fake_features_model)
    assert body['features'] == [LEARN_FEATURE]
    assert body['models'][0]['model'] == 'DeepSeek V4 Pro'


def test_insights_without_microsoft_learn_returns_models_and_no_features() -> None:
    body = _post_insights({'artificial_analysis': aa}, fake_features_model)
    assert body['features'] == []
    assert body['models']


def test_insights_keeps_models_when_features_run_fails() -> None:
    body = _post_insights({'artificial_analysis': aa, 'microsoft_learn': learn}, failing_features_model)
    assert body['features'] == []
    assert body['models']


def _feature(**changes: object) -> FeatureItem:
    """Build a valid feature from Microsoft Learn with some fields changed."""
    return FeatureItem.model_validate({**LEARN_FEATURE, **changes})


def test_sanitize_keeps_only_learn_links_for_features() -> None:
    features = FeaturesDraft(
        features=[
            _feature(title='Learn'),
            _feature(title='Artificial Analysis', url='https://artificialanalysis.ai/models'),
            _feature(title='fremd', url='https://evil.example/x'),
        ]
    )
    result = sanitize(_draft_with([]), features)
    assert [(f.title, f.url) for f in result.features] == [
        ('Learn', LEARN_FEATURE['url']),
        ('Artificial Analysis', None),
        ('fremd', None),
    ]


def test_sanitize_drops_plain_http_learn_links_for_features() -> None:
    features = FeaturesDraft(features=[_feature(url='http://learn.microsoft.com/x')])
    assert sanitize(_draft_with([]), features).features[0].url is None


def test_sanitize_limits_features_to_three_and_drops_invalid_questions() -> None:
    features = FeaturesDraft(
        features=[
            _feature(title='leer', try_prompt='  '),
            _feature(title='lang', try_prompt='x' * 201),
            *[_feature(title=f'F{i}') for i in range(4)],
        ]
    )
    result = sanitize(_draft_with([]), features)
    assert [f.title for f in result.features] == ['F0', 'F1', 'F2']


def test_insights_keeps_models_when_features_run_is_too_slow() -> None:
    body = _post_insights({'artificial_analysis': aa, 'microsoft_learn': learn}, slow_features_model, 0.2)
    assert body['features'] == []
    assert body['models']


def test_news_schema_asks_for_benefit_titles_and_a_question() -> None:
    news = InsightsDraft.model_json_schema()['$defs']['NewsItem']['properties']
    assert 'besser' in news['title']['description']
    assert 'neu bewertet' not in news['title']['description']
    assert not news['try_prompt']['description'].startswith('Optional')


class RequestAborted(BaseException):
    """Stand in for a cancelled request: a BaseException like asyncio.CancelledError, not an Exception."""


def test_features_run_is_cancelled_when_the_request_is_aborted() -> None:
    cancelled = asyncio.Event()

    def aborting_insights_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        raise RequestAborted

    async def waiting_features_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        try:
            await asyncio.sleep(5)
        except asyncio.CancelledError:
            cancelled.set()
            raise
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {'features': []})])

    settings = Settings(agent_token=TOKEN)
    registry = build_registry(settings, overrides={'artificial_analysis': aa, 'microsoft_learn': learn})
    app = create_app(
        settings,
        registry,
        insights_agent=InsightsAgent(FunctionModel(aborting_insights_model)),
        features_agent=FeaturesAgent(FunctionModel(waiting_features_model)),
    )
    app.state.registry = registry  # no lifespan here: the request must run in this test's own event loop

    async def abort_request() -> bool:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url='http://agent') as client:
            with pytest.raises(RequestAborted):
                await client.post('/insights', headers=HEADERS)
        await asyncio.sleep(0.1)  # let the cancellation reach the features run
        return cancelled.is_set()

    assert asyncio.run(abort_request())
