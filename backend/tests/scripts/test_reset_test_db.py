"""Unit tests for the test-schema reset that `make check-backend` runs before alembic (no DB needed)."""

import pytest

from scripts.reset_test_db import SchemaResetter, UnsafeDatabaseError, main

PASSWORD = 'geheimes-test-passwort'


@pytest.mark.parametrize('host', ['localhost', '127.0.0.1'])
def test_check_safe_local_test_database_passes(host: str) -> None:
    SchemaResetter(f'postgresql+asyncpg://smile:{PASSWORD}@{host}:5432/smile_test').check_safe()


@pytest.mark.parametrize('database', ['smile', 'smile_test_copy', 'test', 'smile_testing'])
def test_check_safe_name_without_test_suffix_raises(database: str) -> None:
    with pytest.raises(UnsafeDatabaseError, match='_test'):
        SchemaResetter(f'postgresql+asyncpg://smile:{PASSWORD}@localhost:5432/{database}').check_safe()


@pytest.mark.parametrize('host', ['db', 'db.example.com', '10.0.0.5', '[::1]'])
def test_check_safe_remote_host_raises(host: str) -> None:
    with pytest.raises(UnsafeDatabaseError, match='localhost'):
        SchemaResetter(f'postgresql+asyncpg://smile:{PASSWORD}@{host}:5432/smile_test').check_safe()


def test_main_unsafe_url_returns_error_without_printing_password(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv('SMILE_TEST_DATABASE_URL', f'postgresql+asyncpg://smile:{PASSWORD}@db.example.com:5432/smile')
    assert main() == 1
    out, err = capsys.readouterr()
    assert 'Nothing was deleted' in err
    assert PASSWORD not in out + err


def test_main_missing_url_returns_error(monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> None:
    monkeypatch.delenv('SMILE_TEST_DATABASE_URL', raising=False)
    assert main() == 1
    assert 'SMILE_TEST_DATABASE_URL' in capsys.readouterr().err


def test_main_malformed_url_returns_error(monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]) -> None:
    monkeypatch.setenv('SMILE_TEST_DATABASE_URL', f'kein-url-{PASSWORD}')
    assert main() == 1
    out, err = capsys.readouterr()
    assert 'Nothing was deleted' in err
    assert PASSWORD not in out + err
