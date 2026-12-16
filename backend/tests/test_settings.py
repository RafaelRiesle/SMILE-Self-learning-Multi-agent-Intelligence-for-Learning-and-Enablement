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
