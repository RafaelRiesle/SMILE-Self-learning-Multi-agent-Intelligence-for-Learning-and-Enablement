from .conftest import register


def test_register_login_logout(client):
    me = register(client)
    assert me['name'] == 'Alex' and me['onboarded'] is False and me['enabledServices'] == []
    assert client.get('/api/me').status_code == 200

    # Cookie-Eigenschaften
    cookie = client.cookies.jar._cookies  # noqa: SLF001
    assert any('smile_session' in path for domain in cookie.values() for path in domain.values())

    assert client.post('/api/auth/logout').status_code == 204
    assert client.get('/api/me').status_code == 401

    res = client.post('/api/auth/login', json={'email': 'ALEX@example.com', 'password': 'sehr-geheim-123'})
    assert res.status_code == 200
    assert client.get('/api/me').json()['email'] == 'alex@example.com'


def test_wrong_password_duplicate_email_and_weak_password(client):
    register(client)
    client.post('/api/auth/logout')
    assert client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'falsch'}).status_code == 401
    assert client.post('/api/auth/login', json={'email': 'niemand@example.com', 'password': 'x'}).status_code == 401
    dup = client.post(
        '/api/auth/register', json={'name': 'A', 'email': 'Alex@Example.com', 'password': 'sehr-geheim-123'}
    )
    assert dup.status_code == 409
    weak = client.post('/api/auth/register', json={'name': 'B', 'email': 'b@example.com', 'password': 'kurz'})
    assert weak.status_code == 422


def test_password_is_hashed_in_db(client, settings):
    import asyncio

    from sqlalchemy import select

    from app.db import make_engine, make_sessionmaker
    from app.models import AuthSession, User

    register(client)

    async def read():
        engine = make_engine(settings.database_url)
        async with make_sessionmaker(engine)() as db:
            user = await db.scalar(select(User))
            session = await db.scalar(select(AuthSession))
        await engine.dispose()
        return user, session

    user, session = asyncio.run(read())
    assert user.password_hash.startswith('$argon2id$')
    assert client.cookies.get('smile_session') != session.token_hash  # nur der Hash liegt in der DB


def test_login_rate_limit(client):
    register(client)
    client.post('/api/auth/logout')
    for _ in range(10):
        client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'falsch'})
    res = client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'sehr-geheim-123'})
    assert res.status_code == 429


def test_foreign_origin_is_rejected(client):
    res = client.post(
        '/api/auth/register',
        json={'name': 'X', 'email': 'x@example.com', 'password': 'sehr-geheim-123'},
        headers={'Origin': 'https://boese.example'},
    )
    assert res.status_code == 403
    ok = client.post(
        '/api/auth/register',
        json={'name': 'X', 'email': 'x@example.com', 'password': 'sehr-geheim-123'},
        headers={'Origin': 'http://localhost:5173'},
    )
    assert ok.status_code == 201
