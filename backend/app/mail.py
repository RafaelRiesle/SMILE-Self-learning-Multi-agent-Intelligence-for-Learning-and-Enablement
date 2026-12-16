"""Send mails over SMTP (ADR 0004): Brevo in production, Mailpit locally and on staging."""

import asyncio
import logging
import smtplib
import ssl
from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass
from email.message import EmailMessage
from email.utils import make_msgid
from typing import Annotated

from fastapi import Depends, Request
from pydantic import SecretStr

from .settings import Settings

log = logging.getLogger('smile.mail')

MAIL_FAILED = 'Die Mail konnte gerade nicht verschickt werden. Versuch es bitte später noch einmal.'

# Opens an SMTP connection; smtplib.SMTP in production, a fake in tests (no network).
SmtpFactory = Callable[..., smtplib.SMTP]
NO_PASSWORD = SecretStr('')


@dataclass(frozen=True)
class Mail:
    """Describe one plain-text mail to a single recipient."""

    to: str
    subject: str
    text: str


class MailError(Exception):
    """Signal that a mail could not be sent; the message is safe to show to users."""

    def __init__(self) -> None:
        """Use the German user message, never the SMTP server's text."""
        super().__init__(MAIL_FAILED)


class Mailer(ABC):
    """Send mails; create_app gets one instance, tests use FakeMailer."""

    @abstractmethod
    async def send(self, mail: Mail) -> None:
        """Send one mail or raise MailError."""


class SmtpMailer(Mailer):
    """Send mails through an SMTP server such as Brevo or Mailpit."""

    def __init__(
        self,
        host: str,
        port: int,
        sender: str,
        user: str = '',
        password: SecretStr = NO_PASSWORD,
        starttls: bool = True,
        timeout: float = 10.0,
        smtp_factory: SmtpFactory = smtplib.SMTP,
    ) -> None:
        """Keep the server settings; no connection is opened before the first mail."""
        self._host = host
        self._port = port
        self._sender = sender
        self._user = user
        self._password = password
        self._starttls = starttls
        self._timeout = timeout
        self._smtp_factory = smtp_factory

    @classmethod
    def from_settings(cls, settings: Settings) -> 'SmtpMailer':
        """Build a mailer from the SMILE_SMTP_* and SMILE_MAIL_FROM settings."""
        return cls(
            host=settings.smtp_host,
            port=settings.smtp_port,
            sender=settings.mail_from,
            user=settings.smtp_user,
            password=settings.smtp_password,
            starttls=settings.smtp_starttls,
            timeout=settings.smtp_timeout,
        )

    async def send(self, mail: Mail) -> None:
        """Send one mail in a worker thread, because smtplib blocks."""
        try:
            await asyncio.to_thread(self._send_blocking, mail)
        except (smtplib.SMTPException, OSError) as exc:
            # Only the error type and host: SMTP error texts can repeat the login name or the recipient.
            log.warning('sending mail via %s failed: %s', self._host, type(exc).__name__)
            raise MailError from None

    def _send_blocking(self, mail: Mail) -> None:
        """Open a connection, log in if configured and send the mail."""
        message = EmailMessage()
        message['From'] = self._sender
        message['To'] = mail.to
        message['Subject'] = mail.subject
        message['Message-ID'] = make_msgid(domain=self._sender_domain())
        message.set_content(mail.text)

        with self._smtp_factory(self._host, self._port, timeout=self._timeout) as smtp:
            if self._starttls:
                smtp.starttls(context=ssl.create_default_context())
            if self._user:
                smtp.login(self._user, self._password.get_secret_value())
            smtp.send_message(message)

    def _sender_domain(self) -> str:
        """Return the domain of the sender address, e.g. smile-team.online."""
        return self._sender.rsplit('@', 1)[-1].rstrip('>').strip()


def get_mailer(request: Request) -> Mailer:
    """Return the app's mailer (FastAPI dependency), so endpoints never build their own."""
    return request.app.state.mailer


# Short form for endpoints:  async def endpoint(mailer: MailerDep): ...
MailerDep = Annotated[Mailer, Depends(get_mailer)]
