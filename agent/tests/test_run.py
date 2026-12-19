from pydantic_ai.exceptions import ModelHTTPError, UserError
from pydantic_ai.messages import ModelMessage, ModelResponse, ToolCallPart, ToolReturnPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from agent_service.agents.smile import SmileAgent
from agent_service.catalog import SERVICE_CATALOG

from .conftest import HEADERS, run_body


def tool_names(info: AgentInfo) -> set[str]:
    return {t.name for t in info.function_tools}


def test_token_is_required(client):
    assert client.post('/run', json=run_body()).status_code == 401
    assert client.post('/run', json=run_body(), headers={'X-Agent-Token': 'falsch'}).status_code == 401
    assert client.get('/services').status_code == 401
    assert client.get('/health').status_code == 200


def test_profile_becomes_instructions_and_only_enabled_read_only_tools(client, recorder):
    res = client.post('/run', json=run_body(enabled_services=['jira', 'confluence']), headers=HEADERS)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body['text'] == 'Antwort 1' and body['active_services'] == ['jira']
    assert body['new_messages'], 'neue Verlaufs-Nachrichten fehlen'

    info = recorder.last
    assert 'Projektmanager:in' in info.instructions and 'höchstens drei Sätze' in info.instructions
    assert tool_names(info) == {'jira_search_issues'}  # nur Jira, nur lesend, mit Präfix


def test_no_services_no_tools(client, recorder):
    client.post('/run', json=run_body(), headers=HEADERS)
    assert tool_names(recorder.last) == set()
    assert 'keine Datenquellen verbunden' in recorder.last.instructions


def test_history_roundtrip(client, recorder):
    first = client.post('/run', json=run_body(), headers=HEADERS).json()
    second = client.post(
        '/run', json=run_body(prompt='Und weiter?', history=first['new_messages']), headers=HEADERS
    ).json()
    messages_seen_in_second_run, _ = recorder.calls[-1]
    assert len(messages_seen_in_second_run) > 1
    assert second['text'] == 'Antwort 2'


def test_unknown_service_id_rejected(client):
    assert client.post('/run', json=run_body(enabled_services=['http://evil']), headers=HEADERS).status_code == 422


def test_agent_can_call_enabled_mcp_tool(client, smile_agent: SmileAgent):
    def model_that_uses_jira(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        returns = [p for m in messages for p in getattr(m, 'parts', []) if isinstance(p, ToolReturnPart)]
        if not returns:
            return ModelResponse(parts=[ToolCallPart('jira_search_issues', {'query': 'Status'})])
        content = f'Laut Jira: {returns[0].content}'
        return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, {'text': content})])

    with smile_agent.override(model=FunctionModel(model_that_uses_jira)):
        res = client.post('/run', json=run_body(enabled_services=['jira']), headers=HEADERS)
    assert res.json()['text'] == 'Laut Jira: NORD-12: Statusbericht Freitag'


def test_model_errors_have_clear_messages(client, smile_agent: SmileAgent):
    cases = [
        (UserError('Set the `DEEPSEEK_API_KEY` environment variable'), 'API-Key'),
        (ModelHTTPError(402, 'deepseek-v4-pro', {'error': 'Insufficient Balance'}), 'Guthaben'),
    ]
    for error, expected in cases:

        def failing_model(messages, info, error=error):
            raise error

        with smile_agent.override(model=FunctionModel(failing_model)):
            res = client.post('/run', json=run_body(), headers=HEADERS)
        assert res.status_code == 502
        assert expected in res.json()['detail']


def test_services(client):
    services = {s['id']: s['available'] for s in client.get('/services', headers=HEADERS).json()}
    assert services == {
        'artificial_analysis': False,
        'microsoft_learn': False,
        'microsoft_roadmap': False,
        'openai_docs': False,
        'claude_docs': False,
        'outlook': True,
        'calendar': False,
        'jira': True,
        'confluence': False,
    }


def test_services_name_what_they_read(client):
    reads = {s['id']: s['reads'] for s in client.get('/services', headers=HEADERS).json()}
    assert reads == {spec.id: spec.reads for spec in SERVICE_CATALOG}


def test_services_have_category(client):
    categories = {s['id']: s['category'] for s in client.get('/services', headers=HEADERS).json()}
    assert categories == {
        'artificial_analysis': 'public',
        'microsoft_learn': 'public',
        'microsoft_roadmap': 'public',
        'openai_docs': 'public',
        'claude_docs': 'public',
        'outlook': 'work_data',
        'calendar': 'work_data',
        'jira': 'work_data',
        'confluence': 'work_data',
    }
