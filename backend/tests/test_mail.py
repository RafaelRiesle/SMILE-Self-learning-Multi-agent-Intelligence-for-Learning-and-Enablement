"""SmtpMailer talks SMTP the way Brevo and Mailpit expect and hides server errors from users and logs."""

import asyncio
import logging
import smtplib
from email.message import EmailMessage, Message
from types import TracebackType

import pytest
from pydantic import SecretStr

from app.mail import MAIL_FAILED, Mail, MailError, SmtpMailer
from app.settings import Settings

MAIL = Mail(to='anna@firma.de', subject='Willkommen bei smile', text='Hallo Anna')


class FakeSmtp(smtplib.SMTP):
    """Stand in for smtplib.SMTP: record every call instead of opening a connection."""

    def __init__(self, fail_with: Exception | None = None) -> None:
        """Do not call super().__init__(): it would connect to a real server."""
        self.calls: list[str] = []
        self.sent: list[Message] = []
        self.fail_with = fail_with

    def connect_to(self, host: str, port: int, timeout: float) -> 'FakeSmtp':
        """Act as smtp_factory: record the connection or fail like an unreachable server."""
        self.calls.append(f'connect {host}:{port}')
        if self.fail_with:
            raise self.fail_with
        return self

    def starttls(self, *args: object, **kwargs: object) -> tuple[int, bytes]:
        """Record that the connection was switched to TLS."""
        self.calls.append('starttls')
        return 220, b'ok'

    def login(self, user: str, password: str, *, initial_response_ok: bool = True) -> tuple[int, bytes]:
        """Record the login."""
        self.calls.append(f'login {user} {password}')
        return 235, b'ok'

    def send_message(self, msg: Message, *args: object, **kwargs: object) -> dict:
        """Keep the message instead of sending it."""
        self.sent.append(msg)
        return {}

    def __exit__(
        self, exc_type: type[BaseException] | None, exc_value: BaseException | None, tb: TracebackType | None
    ) -> None:
        """Record the end of the `with` block, where smtplib would send QUIT."""
        self.calls.append('quit')


def make_mailer(
    fake: FakeSmtp,
    host: str = 'smtp-relay.brevo.com',
    port: int = 587,
    user: str = 'login@brevo',
    password: str = 'geheim',
    starttls: bool = True,
) -> SmtpMailer:
    """Build an SmtpMailer (Brevo settings unless overridden) that talks to `fake` instead of the network."""
    return SmtpMailer(
        host=host,
        port=port,
        sender='smile <noreply@smile-team.online>',
        user=user,
        password=SecretStr(password),
        starttls=starttls,
        smtp_factory=fake.connect_to,
    )


def test_send_with_brevo_settings_uses_starttls_and_login() -> None:
    fake = FakeSmtp()
    asyncio.run(make_mailer(fake).send(MAIL))
    assert fake.calls == ['connect smtp-relay.brevo.com:587', 'starttls', 'login login@brevo geheim', 'quit']


def test_send_builds_message_with_sender_recipient_and_text() -> None:
    fake = FakeSmtp()
    asyncio.run(make_mailer(fake).send(MAIL))
    [message] = fake.sent
    assert isinstance(message, EmailMessage)
    assert message['From'] == 'smile <noreply@smile-team.online>'
    assert message['To'] == 'anna@firma.de'
    assert message['Subject'] == 'Willkommen bei smile'
    assert message['Message-ID'].endswith('@smile-team.online>')
    assert message.get_content().strip() == 'Hallo Anna'


def test_send_with_mailpit_settings_skips_tls_and_login() -> None:
    fake = FakeSmtp()
    mailer = make_mailer(fake, host='mailpit', port=1025, user='', password='', starttls=False)
    asyncio.run(mailer.send(MAIL))
    assert fake.calls == ['connect mailpit:1025', 'quit']


@pytest.mark.parametrize(
    'error', [ConnectionRefusedError(), TimeoutError(), smtplib.SMTPAuthenticationError(535, b'login@brevo geheim')]
)
def test_send_failure_raises_mail_error_without_secrets(error: Exception, caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.WARNING)
    with pytest.raises(MailError) as info:
        asyncio.run(make_mailer(FakeSmtp(fail_with=error)).send(MAIL))
    assert str(info.value) == MAIL_FAILED
    assert info.value.__cause__ is None
    assert 'geheim' not in caplog.text and 'login@brevo' not in caplog.text and 'anna@firma.de' not in caplog.text


def test_from_settings_takes_smtp_values() -> None:
    settings = Settings(
        smtp_host='mailpit', smtp_port=1025, smtp_starttls=False, mail_from='smile <noreply@smile-team.online>'
    )
    fake = FakeSmtp()
    mailer = SmtpMailer.from_settings(settings)
    mailer._smtp_factory = fake.connect_to  # only here: swap the network for the fake
    asyncio.run(mailer.send(MAIL))
    assert fake.calls == ['connect mailpit:1025', 'quit']
