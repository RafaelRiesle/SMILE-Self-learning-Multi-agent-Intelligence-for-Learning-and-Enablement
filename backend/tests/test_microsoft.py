"""TokenCipher, MicrosoftOAuth and GraphClient against FakeMicrosoft (no network, no database)."""

import asyncio
import base64
import hashlib
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from pydantic import SecretStr

from app.microsoft import GraphClient, GraphError, MicrosoftAuthError, MicrosoftOAuth, TokenCipher
from tests.conftest import GRAPH_URL, MS_AUTHORITY, MS_TOKEN_KEY, FakeMicrosoft, graph_event, graph_mail

REDIRECT = 'http://localhost:5173/api/microsoft/callback'


def run_with[T](fake: FakeMicrosoft, call: Callable[[MicrosoftOAuth, GraphClient], Awaitable[T]]) -> T:
    """Build OAuth and Graph clients on the fake transport, run `call` and close the HTTP client."""

    async def go() -> T:
        async with httpx.AsyncClient(transport=httpx.MockTransport(fake.handler)) as http:
            oauth = MicrosoftOAuth(MS_AUTHORITY, 'test-client', SecretStr('test-secret'), REDIRECT, http)
            return await call(oauth, GraphClient(GRAPH_URL, http))

    return asyncio.run(go())


def signed_in(fake: FakeMicrosoft) -> str:
    """Return a valid access token from the fake, as a refresh at the start of a check gives it."""
    return run_with(fake, lambda oauth, _: oauth.refresh('refresh-1')).access_token


def test_token_cipher_round_trip_hides_plain_text() -> None:
    cipher = TokenCipher(SecretStr(MS_TOKEN_KEY))
    encrypted = cipher.encrypt('refresh-geheim')
    assert 'refresh-geheim' not in encrypted
    assert cipher.decrypt(encrypted) == 'refresh-geheim'


def test_token_cipher_other_key_raises_auth_error() -> None:
    encrypted = TokenCipher(SecretStr(MS_TOKEN_KEY)).encrypt('refresh-geheim')
    other = TokenCipher(SecretStr(base64.urlsafe_b64encode(b'x' * 32).decode()))
    with pytest.raises(MicrosoftAuthError):
        other.decrypt(encrypted)


def test_authorization_url_has_pkce_state_and_read_scopes() -> None:
    oauth = MicrosoftOAuth(MS_AUTHORITY, 'test-client', SecretStr('test-secret'), REDIRECT, httpx.AsyncClient())
    verifier = MicrosoftOAuth.new_code_verifier()
    url = urlsplit(oauth.authorization_url('state-123', verifier))
    query = {k: v[0] for k, v in parse_qs(url.query).items()}
    assert f'{url.scheme}://{url.netloc}{url.path}' == f'{MS_AUTHORITY}/oauth2/v2.0/authorize'
    expected = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    assert query['code_challenge'] == expected
    assert query['code_challenge_method'] == 'S256'
    assert query['state'] == 'state-123'
    assert query['redirect_uri'] == REDIRECT
    assert query['response_type'] == 'code'
    assert query['scope'].split() == ['offline_access', 'User.Read', 'Mail.Read', 'Calendars.Read']
    assert 'test-secret' not in url.query


def test_code_verifier_is_long_and_random() -> None:
    first, second = MicrosoftOAuth.new_code_verifier(), MicrosoftOAuth.new_code_verifier()
    assert first != second
    assert 43 <= len(first) <= 128


def test_exchange_code_with_matching_verifier_returns_tokens() -> None:
    fake = FakeMicrosoft()
    verifier = MicrosoftOAuth.new_code_verifier()
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
    fake.valid_codes['good-code'] = challenge
    tokens = run_with(fake, lambda oauth, _: oauth.exchange_code('good-code', verifier))
    assert tokens.access_token == 'access-1'
    assert tokens.refresh_token == 'refresh-2'


def test_exchange_code_with_wrong_verifier_raises_auth_error() -> None:
    fake = FakeMicrosoft()
    fake.valid_codes['good-code'] = 'other-challenge'
    with pytest.raises(MicrosoftAuthError):
        run_with(fake, lambda oauth, _: oauth.exchange_code('good-code', MicrosoftOAuth.new_code_verifier()))


def test_refresh_revoked_token_raises_auth_error() -> None:
    fake = FakeMicrosoft()
    fake.revoked = True
    with pytest.raises(MicrosoftAuthError):
        run_with(fake, lambda oauth, _: oauth.refresh('refresh-1'))


def test_token_set_repr_hides_tokens() -> None:
    tokens = run_with(FakeMicrosoft(), lambda oauth, _: oauth.refresh('refresh-1'))
    assert 'access-1' not in repr(tokens)
    assert 'refresh-2' not in repr(tokens)


def test_me_email_reads_account_address() -> None:
    fake = FakeMicrosoft()
    token = signed_in(fake)
    assert run_with(fake, lambda _, graph: graph.me_email(token)) == 'testperson@example.com'


def test_mail_delta_follows_next_links_and_parses_items() -> None:
    fake = FakeMicrosoft()
    fake.mail = [graph_mail('m1'), graph_mail('m2'), graph_mail('m3', subject='Dritte')]
    token = signed_in(fake)
    since = datetime(2026, 12, 1, tzinfo=UTC)
    page = run_with(fake, lambda _, graph: graph.mail_delta(token, None, since=since))
    assert [i.item_id for i in page.items] == ['m1', 'm2', 'm3']
    first = page.items[0]
    assert first.source == 'outlook'
    assert first.subject == 'Angebot bis Freitag'
    assert first.sender == 'Kim Muster'
    assert first.occurred_at == datetime(2099, 1, 1, 9, 30, tzinfo=UTC)
    assert first.created_at == first.occurred_at
    assert first.removed is False
    assert 'deltatoken=' in page.delta_link
    first_call = fake.graph_calls()[0].url
    assert first_call.params['$filter'] == 'receivedDateTime ge 2026-12-01T00:00:00Z'
    assert 'bodyPreview' in first_call.params['$select']


def test_mail_delta_with_link_returns_only_changes() -> None:
    fake = FakeMicrosoft()
    token = signed_in(fake)
    since = datetime(2026, 12, 1, tzinfo=UTC)
    first = run_with(fake, lambda _, graph: graph.mail_delta(token, None, since=since))
    fake.mail_changes = [graph_mail('neu'), {'id': 'weg', '@removed': {'reason': 'deleted'}}]
    page = run_with(fake, lambda _, graph: graph.mail_delta(token, first.delta_link, since=since))
    assert [(i.item_id, i.removed) for i in page.items] == [('neu', False), ('weg', True)]
    assert page.delta_link != first.delta_link


def test_mail_delta_cuts_long_texts_to_contract_limits() -> None:
    fake = FakeMicrosoft()
    mail = graph_mail('m1', subject='S' * 400)
    mail['bodyPreview'] = 'P' * 400
    fake.mail = [mail]
    token = signed_in(fake)
    item = run_with(fake, lambda _, graph: graph.mail_delta(token, None, since=datetime.now(UTC))).items[0]
    assert len(item.subject) == 255
    assert len(item.preview) == 255


def test_calendar_delta_reads_window_organizer_and_times() -> None:
    fake = FakeMicrosoft()
    fake.events = [graph_event('e1')]
    token = signed_in(fake)
    start, end = datetime(2026, 12, 18, tzinfo=UTC), datetime(2027, 1, 1, tzinfo=UTC)
    page = run_with(fake, lambda _, graph: graph.calendar_delta(token, None, start=start, end=end))
    item = page.items[0]
    assert (item.source, item.subject, item.sender) == ('calendar', 'Workshop KI', 'Sam Beispiel')
    assert item.occurred_at == datetime(2099, 1, 2, 10, tzinfo=UTC)
    assert item.ends_at == datetime(2099, 1, 2, 11, tzinfo=UTC)
    assert item.created_at == datetime(2099, 1, 1, 8, tzinfo=UTC)
    call = fake.graph_calls()[0]
    assert call.url.params['startDateTime'] == '2026-12-18T00:00:00Z'
    assert call.url.params['endDateTime'] == '2027-01-01T00:00:00Z'
    assert call.headers['Prefer'].count('outlook.timezone="UTC"') == 1


def test_graph_401_raises_auth_error() -> None:
    fake = FakeMicrosoft()
    token = signed_in(fake)
    fake.graph_rejects = True
    with pytest.raises(MicrosoftAuthError):
        run_with(fake, lambda _, graph: graph.mail_delta(token, None, since=datetime.now(UTC)))


def test_graph_unavailable_raises_graph_error() -> None:
    fake = FakeMicrosoft()
    token = signed_in(fake)
    fake.down = True
    with pytest.raises(GraphError):
        run_with(fake, lambda _, graph: graph.me_email(token))
