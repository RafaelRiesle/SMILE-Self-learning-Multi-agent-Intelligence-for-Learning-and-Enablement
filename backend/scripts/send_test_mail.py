"""Send one test mail to check the mail settings (Brevo in production, Mailpit locally and on staging).

Run from `backend/` locally, or in the backend container (it has no uv; the venv is on PATH):

    uv run python -m scripts.send_test_mail <email>
    docker compose exec backend python -m scripts.send_test_mail <email>
"""

import argparse
import asyncio
import sys

from app.mail import Mail, Mailer, MailError, SmtpMailer
from app.settings import Settings, get_settings

SUBJECT = 'Testmail von smile'
TEXT = (
    'Hallo,\n\n'
    'diese Mail kommt von smile. Wenn du sie liest, funktioniert der Mail-Versand.\n\n'
    'Du musst nichts weiter tun.\n\n'
    'Dein smile-Team\n'
)


def main(argv: list[str] | None = None, settings: Settings | None = None, mailer: Mailer | None = None) -> int:
    """Parse the command line, send the test mail and return the process exit code."""
    parser = argparse.ArgumentParser(prog='python -m scripts.send_test_mail', description='Send a test mail.')
    parser.add_argument('email', help='address that should receive the test mail')
    args = parser.parse_args(argv)

    settings = settings or get_settings()
    mailer = mailer or SmtpMailer.from_settings(settings)
    email = args.email.strip()
    try:
        asyncio.run(mailer.send(Mail(to=email, subject=SUBJECT, text=TEXT)))
    except MailError:
        # The mailer has already logged the error type; never print settings here, they contain the password.
        print(
            f'Sending via {settings.smtp_host}:{settings.smtp_port} failed. Check SMTP_* and the network.',
            file=sys.stderr,
        )
        return 1
    print(f'Test mail sent to {email} via {settings.smtp_host}:{settings.smtp_port}.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
