"""
Profil und Dienst-Schalter kommen aus der DB und gehen an den Agent; Verläufe werden in
PostgreSQL gespeichert und sind strikt pro Nutzer:in getrennt.
"""

from fastapi.testclient import TestClient
from sqlalchemy import insert

from app.models import UserService, UserServiceGrant
from app.schemas import WorkDataServiceId
from app.settings import Settings

from .conftest import FakeAgent, execute, make_admin, register


def grant(settings: Settings, user_id: str, *service_ids: WorkDataServiceId) -> None:
    """Insert grant rows directly, as if an admin had granted the work data sources."""
    execute(settings, insert(UserServiceGrant).values([{'user_id': user_id, 'service_id': s} for s in service_ids]))


def onboard(client, **profile):
    body = {'position': 'project_manager', 'answerStyle': 'concise', 'updateDay': 'monday', 'onboarded': True}
    res = client.patch('/api/me', json={**body, **profile})
    assert res.status_code == 200, res.text
    return res.json()


def test_chat_requires_login(client):
    assert client.post('/api/chat', json={'message': 'Hi'}).status_code == 401
    assert client.get('/api/conversations').status_code == 401


def test_profile_and_toggles_from_db_are_sent_to_agent(
    client: TestClient, agent: FakeAgent, settings: Settings
) -> None:
    grant(settings, register(client)['id'], 'jira', 'confluence')
    onboard(client, enabledServices=['jira', 'confluence'])

    res = client.post('/api/chat', json={'message': 'Was kann ich tun?'})
    assert res.status_code == 200, res.text
    assert res.json()['activeServices'] == ['jira']

    sent = agent.last
    assert sent['profile'] == {
        'name': 'Alex',
        'position': 'project_manager',
        'answer_style': 'concise',
        'update_day': 'monday',
        'ai_experience': None,
    }
    assert sent['enabled_services'] == ['confluence', 'jira']
    assert sent['history'] == []

    client.patch('/api/me', json={'enabledServices': [], 'answerStyle': 'detailed'})
    client.post('/api/chat', json={'message': 'Und jetzt?'})
    assert agent.last['enabled_services'] == [] and agent.last['profile']['answer_style'] == 'detailed'


def test_chat_sends_ai_experience_from_db(client: TestClient, agent: FakeAgent) -> None:
    register(client)
    onboard(client, aiExperience='beginner')

    # A value in the chat request is ignored: the profile always comes from the database.
    res = client.post('/api/chat', json={'message': 'Wie fange ich an?', 'aiExperience': 'advanced'})
    assert res.status_code == 200, res.text
    assert agent.last['profile']['ai_experience'] == 'beginner'

    client.patch('/api/me', json={'aiExperience': None})
    client.post('/api/chat', json={'message': 'Und jetzt?'})
    assert agent.last['profile']['ai_experience'] is None


def test_context_goes_into_prompt_not_profile(client, agent):
    register(client)
    client.post(
        '/api/chat',
        json={
            'message': 'Welche Methode passt?',
            'scenario': 'mail',
            'context': {'source': 'E-Mail', 'title': 'Projektstatus für Freitag', 'detail': 'Team Nord'},
        },
    )
    assert agent.last['prompt'].startswith('Kontext (E-Mail): Projektstatus für Freitag')


def test_conversation_history_is_persisted_and_sent_back(client, make_client, agent):
    register(client)
    onboard(client)
    conv_id = client.post(
        '/api/chat',
        json={
            'message': 'Welche Methode passt?',
            'scenario': 'mail',
            'context': {'source': 'E-Mail', 'title': 'Projektstatus für Freitag', 'detail': 'Team Nord'},
        },
    ).json()['conversationId']
    client.post('/api/chat', json={'message': 'Und mit welchem Modell?', 'conversationId': conv_id})
    assert agent.last['history'] == [{'kind': 'request', 'n': 1}, {'kind': 'response', 'n': 1}]

    # „Neustart": neue App-Instanz, gleiche DB -> Verlauf ist noch da
    restarted = make_client()
    restarted.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'sehr-geheim-123'})
    convs = restarted.get('/api/conversations').json()
    assert [c['title'] for c in convs] == ['Projektstatus für Freitag'] and convs[0]['scenario'] == 'mail'

    detail = restarted.get(f'/api/conversations/{conv_id}').json()
    assert [m['role'] for m in detail['messages']] == ['user', 'smile', 'user', 'smile']
    assert detail['messages'][1]['method'] == 'Rollen-Prompt'

    restarted.post('/api/chat', json={'message': 'Danke!', 'conversationId': conv_id})
    assert len(agent.last['history']) == 4  # beide bisherigen Turns, in Reihenfolge
    assert [m['n'] for m in agent.last['history']] == [1, 1, 2, 2]


def test_users_cannot_see_each_others_conversations(client):
    register(client, 'alex@example.com', 'Alex')
    conv_id = client.post('/api/chat', json={'message': 'Geheime Frage von Alex'}).json()['conversationId']
    client.post('/api/auth/logout')

    register(client, 'sam@example.com', 'Sam')
    assert client.get('/api/conversations').json() == []
    assert client.get(f'/api/conversations/{conv_id}').status_code == 404
    assert client.delete(f'/api/conversations/{conv_id}').status_code == 404
    assert client.post('/api/chat', json={'message': 'Hi', 'conversationId': conv_id}).status_code == 404
    assert client.post('/api/methods/applied', json={'method': 'X', 'conversationId': conv_id}).status_code == 404

    client.post('/api/auth/logout')
    client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'sehr-geheim-123'})
    assert len(client.get('/api/conversations').json()) == 1


def test_delete_conversation(client):
    register(client)
    conv_id = client.post('/api/chat', json={'message': 'Hi'}).json()['conversationId']
    assert client.delete(f'/api/conversations/{conv_id}').status_code == 204
    assert client.get('/api/conversations').json() == []


def test_ki_kompass_counts_applied_methods(client):
    register(client)
    assert client.get('/api/me').json()['appliedMethodsThisWeek'] == 0
    conv_id = client.post('/api/chat', json={'message': 'Hi'}).json()['conversationId']
    body = {'method': 'Rollen-Prompt', 'recommendedModel': 'DeepSeek V4 Pro', 'conversationId': conv_id}
    assert client.post('/api/methods/applied', json=body).json() == {'appliedMethodsThisWeek': 1}
    assert client.get('/api/me').json()['appliedMethodsThisWeek'] == 1
    assert client.get(f'/api/conversations/{conv_id}').json()['appliedMethods'] == ['Rollen-Prompt']


def test_agent_errors_are_passed_on_and_nothing_is_saved(client, agent):
    register(client)
    agent.fail_with = (502, 'Guthaben beim Modell-Anbieter ist aufgebraucht.')
    res = client.post('/api/chat', json={'message': 'Hi'})
    assert res.status_code == 502 and 'Guthaben' in res.json()['detail']

    agent.fail_with, agent.down = None, True
    res = client.post('/api/chat', json={'message': 'Hi'})
    assert res.status_code == 503 and 'nicht erreichbar' in res.json()['detail']
    assert client.get('/api/conversations').json() == []  # fehlgeschlagene Runs hinterlassen keine Gespräche


def test_services_endpoint(client, agent):
    register(client)
    services = {s['id']: s['available'] for s in client.get('/api/services').json()}
    assert services == {
        'artificial_analysis': False,
        'outlook': True,
        'calendar': False,
        'jira': True,
        'confluence': False,
    }
    agent.down = True
    assert not any(s['available'] for s in client.get('/api/services').json())


def test_revoked_grant_is_missing_from_enabled_services(
    client: TestClient, agent: FakeAgent, settings: Settings
) -> None:
    register(client)
    make_admin(settings)
    person_id = register(client, email='kim@example.com', name='Kim')['id']
    grant(settings, person_id, 'jira', 'confluence')
    assert client.patch('/api/me', json={'enabledServices': ['artificial_analysis', 'jira', 'confluence']}).is_success
    client.post('/api/auth/logout')
    client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'sehr-geheim-123'})
    res = client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['confluence']})
    assert res.status_code == 200, res.text

    client.post('/api/auth/logout')
    client.post('/api/auth/login', json={'email': 'kim@example.com', 'password': 'sehr-geheim-123'})
    assert client.post('/api/chat', json={'message': 'Welche Tickets sind offen?'}).status_code == 200
    assert agent.last['enabled_services'] == ['artificial_analysis', 'confluence']


def test_enabled_service_without_grant_is_not_sent_to_agent(
    client: TestClient, agent: FakeAgent, settings: Settings
) -> None:
    # Legacy row: switched on before grants existed, so there is no grant.
    user_id = register(client)['id']
    execute(
        settings,
        insert(UserService).values(
            [{'user_id': user_id, 'service_id': s} for s in ('artificial_analysis', 'jira', 'confluence')]
        ),
    )
    grant(settings, user_id, 'confluence')

    assert client.post('/api/chat', json={'message': 'Welche Tickets sind offen?'}).status_code == 200
    assert agent.last['enabled_services'] == ['artificial_analysis', 'confluence']


def test_jira_reaches_agent_only_after_admin_grant_and_switch_on(
    client: TestClient, agent: FakeAgent, settings: Settings
) -> None:
    # Acceptance criteria 1-3 of AGALL-98, walked through the real endpoints.
    register(client)
    make_admin(settings)
    person_id = register(client, email='kim@example.com', name='Kim')['id']

    # 3: a public source needs no grant.
    assert client.patch('/api/me', json={'enabledServices': ['artificial_analysis']}).is_success
    # 1: without a grant jira cannot be switched on and does not reach the agent.
    assert client.patch('/api/me', json={'enabledServices': ['artificial_analysis', 'jira']}).status_code == 403
    assert client.post('/api/chat', json={'message': 'Welche Tickets sind offen?'}).status_code == 200
    assert agent.last['enabled_services'] == ['artificial_analysis']

    client.post('/api/auth/logout')
    client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'sehr-geheim-123'})
    assert client.patch(f'/api/admin/users/{person_id}', json={'grantedServices': ['jira']}).status_code == 200
    client.post('/api/auth/logout')
    client.post('/api/auth/login', json={'email': 'kim@example.com', 'password': 'sehr-geheim-123'})

    # 2: a grant alone does not switch jira on; once the person does, it reaches the agent.
    assert client.post('/api/chat', json={'message': 'Welche Tickets sind offen?'}).status_code == 200
    assert agent.last['enabled_services'] == ['artificial_analysis']
    assert client.patch('/api/me', json={'enabledServices': ['artificial_analysis', 'jira']}).is_success
    assert client.post('/api/chat', json={'message': 'Welche Tickets sind offen?'}).status_code == 200
    assert agent.last['enabled_services'] == ['artificial_analysis', 'jira']


def test_chat_works_without_catalog_and_sends_only_granted_sources(
    client: TestClient, agent: FakeAgent, settings: Settings
) -> None:
    agent.catalog_down = True  # before login, so no catalog was ever loaded
    user_id = register(client)['id']
    execute(
        settings,
        insert(UserService).values([{'user_id': user_id, 'service_id': s} for s in ('artificial_analysis', 'jira')]),
    )
    grant(settings, user_id, 'jira')

    res = client.post('/api/chat', json={'message': 'Was ist offen?'})
    assert res.status_code == 200, res.text
    assert agent.last['enabled_services'] == ['jira']
