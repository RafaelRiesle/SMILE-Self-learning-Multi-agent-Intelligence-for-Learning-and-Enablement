"""Settings parse the mail configuration and never show the SMTP password."""

from app.settings import Settings


def test_invite_domains_are_split_lowercased_and_stripped() -> None:
    settings = Settings(invite_domains=' Firma.de, hs-reutlingen.de ,,')
    assert settings.invite_domain_list == ['firma.de', 'hs-reutlingen.de']


def test_invite_domains_empty_gives_empty_list() -> None:
    assert Settings(invite_domains='').invite_domain_list == []


def test_smtp_password_is_hidden_in_repr() -> None:
    settings = Settings(smtp_password='geheimes-passwort')
    assert 'geheimes-passwort' not in repr(settings)
    assert settings.smtp_password.get_secret_value() == 'geheimes-passwort'


def test_public_url_drops_trailing_slash() -> None:
    assert Settings(public_url='https://smile-team.online/').public_url == 'https://smile-team.online'


def test_microsoft_without_variables_is_not_configured() -> None:
    assert Settings(ms_client_id='', ms_client_secret='', ms_token_key='').microsoft_configured is False


def test_microsoft_with_all_variables_is_configured() -> None:
    settings = Settings(ms_client_id='app-id', ms_client_secret='client-secret', ms_token_key='fernet-key')
    assert settings.microsoft_configured is True


def test_microsoft_secrets_are_hidden_in_repr() -> None:
    settings = Settings(ms_client_secret='client-secret-xyz', ms_token_key='fernet-key-xyz')
    assert 'client-secret-xyz' not in repr(settings)
    assert 'fernet-key-xyz' not in repr(settings)
