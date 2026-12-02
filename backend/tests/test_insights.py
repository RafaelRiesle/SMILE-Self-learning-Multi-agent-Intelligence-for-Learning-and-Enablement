"""Home-Überblick: GET /api/insights liefert den gespeicherten Stand und erneuert ihn im Hintergrund."""

from .conftest import register


def wait_for_refresh(client) -> None:
    client.portal.call(client.app.state.insights.wait)


def test_insights_requires_login(client):
    assert client.get('/api/insights').status_code == 401


def test_first_call_starts_refresh_then_returns_live_data(client, agent):
    register(client)
    first = client.get('/api/insights')
    assert first.status_code == 200, first.text
    assert first.json()['status'] in {'refreshing', 'ok'}

    wait_for_refresh(client)
    body = client.get('/api/insights').json()
    assert body['status'] == 'ok' and body['asOf']
    assert body['models'][0] == {
        'useCase': 'texts',
        'model': 'DeepSeek V4 Pro',
        'creator': 'DeepSeek',
        'highlight': 'Intelligence Index 71',
        'description': 'Probier es für E-Mails aus.',
        'url': 'https://artificialanalysis.ai/models/deepseek-v4-pro',
    }
    assert body['news'][0]['title'] == 'Neu bewertet'

    client.get('/api/insights')  # Stand ist frisch -> kein neuer Abruf
    assert agent.insights_calls == 1


def test_agent_error_is_reported_and_not_stored(client, agent):
    register(client)
    agent.fail_with = (409, 'Artificial Analysis ist im Agent nicht verbunden.')
    client.get('/api/insights')
    wait_for_refresh(client)

    body = client.get('/api/insights').json()
    assert body['status'] == 'unavailable'
    assert body['models'] == []
    assert body['message'] == 'Artificial Analysis ist im Agent nicht verbunden.'
    assert agent.insights_calls == 1  # Wartezeit nach Fehlschlag: kein Dauerfeuer


def test_empty_result_is_not_stored(client, agent):
    register(client)
    agent.insights_result = {'models': [], 'news': []}
    client.get('/api/insights')
    wait_for_refresh(client)
    body = client.get('/api/insights').json()
    assert body['status'] == 'unavailable' and 'keine Modelle' in body['message']


def test_refresh_on_startup(settings, make_client, agent):
    settings.insights_refresh_on_startup = True
    client = make_client()
    wait_for_refresh(client)
    assert agent.insights_calls == 1
    register(client)
    assert client.get('/api/insights').json()['status'] == 'ok'
