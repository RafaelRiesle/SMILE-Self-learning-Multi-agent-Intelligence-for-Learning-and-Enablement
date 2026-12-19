"""Briefing cleanup: the model numbers its drafts, agent code maps them back to the request's item ids."""

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from pydantic_ai.messages import ModelMessage, ModelResponse, ToolCallPart, UserPromptPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from agent_service.agents.briefing import BriefingAgent
from agent_service.briefings import LIMITS, BriefingDraft, BriefingDrafts, build_prompt, max_length, sanitize
from agent_service.main import create_app
from agent_service.mcp_registry import build_registry
from agent_service.schemas import Briefing, BriefingItem
from agent_service.settings import Settings

from .conftest import HEADERS, TOKEN

ITEMS = [
    BriefingItem(item_id='graph-mail-1', source='outlook', subject='Angebot', sender='Kim', preview='Bis Freitag?'),
    BriefingItem(
        item_id='graph-event-2',
        source='calendar',
        subject='Workshop',
        occurred_at=datetime(2099, 1, 2, 10, tzinfo=UTC),
        ends_at=datetime(2099, 1, 2, 11, tzinfo=UTC),
    ),
]


def draft(number: int, summary: str = 'Worum es geht.', recommendation: str = 'So hilft KI.') -> BriefingDraft:
    return BriefingDraft(number=number, summary=summary, recommendation=recommendation)


def test_sanitize_keeps_request_order_and_copies_item_ids() -> None:
    result = sanitize(BriefingDrafts(briefings=[draft(2, 'Termin.'), draft(1, 'Mail.')]), ITEMS)
    assert [(b.item_id, b.summary) for b in result.briefings] == [
        ('graph-mail-1', 'Mail.'),
        ('graph-event-2', 'Termin.'),
    ]


def test_sanitize_drops_invented_duplicate_and_empty_numbers() -> None:
    drafts = [draft(1, 'Erste.'), draft(1, 'Doppelt.'), draft(3), draft(0), draft(2, summary='  ')]
    result = sanitize(BriefingDrafts(briefings=drafts), ITEMS)
    assert [(b.item_id, b.summary) for b in result.briefings] == [('graph-mail-1', 'Erste.')]


def test_sanitize_cuts_texts_to_contract_limits() -> None:
    long = BriefingDraft(
        number=1, summary='S' * 500, recommendation='R' * 500, method='M' * 300, recommended_model='X' * 300
    )
    [briefing] = sanitize(BriefingDrafts(briefings=[long]), ITEMS).briefings
    assert (len(briefing.summary), len(briefing.recommendation)) == (300, 400)
    assert (len(briefing.method or ''), len(briefing.recommended_model or '')) == (200, 200)


def test_limits_follow_briefing_schema() -> None:
    schema = Briefing.model_json_schema()['properties']
    for field, limit in LIMITS.items():
        options = schema[field].get('anyOf', [schema[field]])
        assert limit == next(o['maxLength'] for o in options if 'maxLength' in o), field


def test_max_length_reads_contract_value() -> None:
    assert max_length('item_id') == 512


def test_sanitize_turns_blank_method_into_none() -> None:
    blank = BriefingDraft(number=1, summary='S.', recommendation='R.', method=' ', recommended_model='')
    [briefing] = sanitize(BriefingDrafts(briefings=[blank]), ITEMS).briefings
    assert (briefing.method, briefing.recommended_model) == (None, None)


def test_build_prompt_numbers_items_without_graph_ids() -> None:
    prompt = build_prompt(ITEMS)
    assert 'graph-mail-1' not in prompt
    assert 'graph-event-2' not in prompt
    assert '"number": 1' in prompt and '"number": 2' in prompt
    assert '"subject": "Angebot"' in prompt
    assert '2099-01-02T10:00:00Z' in prompt


def briefing_body(count: int = 2) -> dict:
    """Return a BriefingRequest with `count` mails, as the backend's BriefingWatcher sends it."""
    items = [
        {'item_id': f'graph-{n}', 'source': 'outlook', 'subject': f'Mail {n}', 'preview': 'Hallo'}
        for n in range(1, count + 1)
    ]
    return {'profile': {'name': 'Alex'}, 'items': items}


def reversed_drafts(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    """Answer every numbered item, deliberately in reverse order."""
    prompts = [p.content for m in messages for p in getattr(m, 'parts', []) if isinstance(p, UserPromptPart)]
    count = ''.join(c for c in prompts if isinstance(c, str)).count('"number"')
    drafts = [
        {'number': n, 'summary': f'Zusammenfassung {n}.', 'recommendation': 'Lass KI eine Antwort entwerfen.'}
        for n in range(count, 0, -1)
    ]
    return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {'briefings': drafts})])


def briefing_client(model: FunctionModel) -> TestClient:
    settings = Settings(agent_token=TOKEN)
    app = create_app(settings, build_registry(settings, overrides={}), briefing_agent=BriefingAgent(model))
    return TestClient(app)


def test_briefings_two_items_return_two_results_in_request_order() -> None:
    with briefing_client(FunctionModel(reversed_drafts)) as client:
        res = client.post('/briefings', json=briefing_body(2), headers=HEADERS)
    assert res.status_code == 200, res.text
    body = res.json()['briefings']
    assert [(b['item_id'], b['summary']) for b in body] == [
        ('graph-1', 'Zusammenfassung 1.'),
        ('graph-2', 'Zusammenfassung 2.'),
    ]


@pytest.mark.parametrize('headers', [{}, {'X-Agent-Token': 'falsch'}], ids=['missing', 'wrong'])
def test_briefings_without_valid_token_returns_401(headers: dict) -> None:
    with briefing_client(FunctionModel(reversed_drafts)) as client:
        res = client.post('/briefings', json=briefing_body(), headers=headers)
    assert res.status_code == 401


def test_briefings_model_failure_returns_502_and_logs_no_mail_content(caplog: pytest.LogCaptureFixture) -> None:
    def broken(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        raise RuntimeError('Antwort enthielt: Mail 1 Hallo')

    with briefing_client(FunctionModel(broken)) as client:
        res = client.post('/briefings', json=briefing_body(), headers=HEADERS)
    assert res.status_code == 502
    assert res.json() == {'detail': 'SMILE konnte gerade nicht antworten.'}
    assert 'Briefing-Run fehlgeschlagen (RuntimeError)' in caplog.text
    assert 'Mail 1' not in caplog.text


def test_briefings_more_than_20_items_returns_422() -> None:
    with briefing_client(FunctionModel(reversed_drafts)) as client:
        res = client.post('/briefings', json=briefing_body(21), headers=HEADERS)
    assert res.status_code == 422
