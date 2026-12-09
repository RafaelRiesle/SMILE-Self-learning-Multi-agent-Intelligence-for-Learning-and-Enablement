"""The test-mail command sends one German mail through the configured mailer and reports failures without secrets."""

import pytest

from app.settings import Settings
from scripts.send_test_mail import SUBJECT, main

from ..conftest import FakeMailer


def test_send_test_mail_sends_one_mail_and_returns_0(
    settings: Settings, mailer: FakeMailer, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main([' anna@firma.de '], settings=settings, mailer=mailer) == 0

    assert [(m.to, m.subject) for m in mailer.sent] == [('anna@firma.de', SUBJECT)]
    assert 'funktioniert der Mail-Versand' in mailer.last.text
    assert 'Test mail sent to anna@firma.de' in capsys.readouterr().out


def test_send_test_mail_server_down_returns_1_without_password(
    mailer: FakeMailer, capsys: pytest.CaptureFixture[str]
) -> None:
    settings = Settings(smtp_host='smtp-relay.brevo.com', smtp_port=587, smtp_user='login', smtp_password='geheim')
    mailer.down = True

    assert main(['anna@firma.de'], settings=settings, mailer=mailer) == 1

    out, err = capsys.readouterr()
    assert 'smtp-relay.brevo.com:587 failed' in err
    assert 'geheim' not in out + err and 'login' not in out + err


def test_send_test_mail_without_email_exits_with_usage(settings: Settings, mailer: FakeMailer) -> None:
    with pytest.raises(SystemExit) as exc:
        main([], settings=settings, mailer=mailer)
    assert exc.value.code == 2
    assert mailer.sent == []
