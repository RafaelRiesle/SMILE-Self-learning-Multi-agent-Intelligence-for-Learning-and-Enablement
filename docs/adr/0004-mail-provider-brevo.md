
# AGALL-110: Mail-Versand im Backend

## Ziel

Das Backend kann Mails über Brevo (SMTP) verschicken. Lokal und auf Staging fängt Mailpit alle Mails ab.
Inhalte der einzelnen Mails kommen mit AGALL-111, -113, -115.

## Betroffene Dateien

- backend/app/mail.py (neu): Mail, MailError, Mailer, SmtpMailer
- backend/app/settings.py, backend/app/main.py (create_app(mailer=...))
- backend/scripts/send_test_mail.py (neu)
- backend/tests/test_mail.py (neu), backend/tests/conftest.py (FakeMailer)
- .env.template, backend/.env.example, docker-compose.yaml (Netz `mail`, Variablen), docker-compose.dev.yaml (Mailpit)
- docs/adr/0004-mail-provider-brevo.md (neu)

## Entscheidungen

- Kein neues Paket: smtplib + asyncio.to_thread.
- Netz `mail` (nicht intern) nur für das Backend; Docker kann nicht auf einen Host beschränken, das tut der Code.
- Versandfehler -> MailError -> 503 mit deutscher Meldung; Log ohne Zugangsdaten.
- Testmail per Skript, kein Endpoint.

## Neue Variablen (In Coolify setzen)

SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_STARTTLS, MAIL_FROM, INVITE_DOMAINS

## Risiken

- Backend bekommt Internetzugang (Ask first, Stufe 3).
- Ohne SPF/DKIM landen Mails im Spam.

## Aufgaben

- [ ] ADR 0004
- [ ] Variablen (5-Schritte-Regel)
- [ ] Mailer + Tests
- [ ] create_app + FakeMailer
- [ ] Testmail-Skript
- [ ] Docker: Netz + Mailpit lokal
- [ ] Staging + Produktion in Coolify
- [ ] Checks, Review, PR

## Offene Fragen

- Staging: Mailpit als eigene Coolify-Ressource oder als Compose-Profile?
- Erste Werte für INVITE_DOMAINS?
