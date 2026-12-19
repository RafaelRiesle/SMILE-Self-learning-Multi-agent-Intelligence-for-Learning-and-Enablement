"""
FastAPI-App für das SMILE-Frontend (Login, Profil, Verläufe). Die KI-Arbeit macht der Agent-Service.

  POST   /api/auth/login | /api/auth/logout   (accounts only from invitations, see below)
  GET    /api/me            PATCH /api/me          POST /api/methods/applied
  POST   /api/chat
  GET    /api/conversations GET/DELETE /api/conversations/{id}
  GET    /api/services      GET /api/health
  GET    /api/admin/users   PATCH /api/admin/users/{id}   (user management, admins only)
  GET    /api/insights      Home-Überblick aus Artificial Analysis
  GET    /api/notifications POST /api/notifications/{id}/read   POST /api/notifications/read-all
  POST   /api/auth/invitations/check | /api/auth/invitations/accept
  POST   /api/auth/password-reset | /api/auth/password-reset/confirm
  POST   /api/me/password   POST /api/me/delete
  GET/POST /api/admin/invitations   POST /api/admin/invitations/{id}/resend   DELETE /api/admin/invitations/{id}
  GET/DELETE /api/microsoft   POST /api/microsoft/connect   GET /api/microsoft/callback   (ADR 0006)
  GET    /api/briefings     cards on new mails and appointments (ADR 0006)

Start lokal:  uv run alembic upgrade head && uv run uvicorn app.main:app --reload --port 8000
"""

from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from .access import ServiceAccess
from .agent_client import AgentClient
from .briefings import BriefingWatcher
from .catalog import ServiceCatalog
from .db import DbSession, make_engine, make_sessionmaker
from .insights import InsightsService
from .mail import Mailer, MailError, SmtpMailer
from .microsoft import GraphClient, MicrosoftConnections, MicrosoftOAuth, TokenCipher
from .notifications import NotificationService, WeeklySchedule
from .password_reset import RESET_REQUESTS_PER_HOUR, TOO_MANY_RESETS
from .routers import admin, auth, briefings, chat, conversations, insights, invitations, me, microsoft, notifications
from .schemas import ServiceInfo
from .security import CurrentUser, LoginRateLimiter, OriginCheckMiddleware
from .settings import Settings, get_settings


def create_app(
    settings: Settings | None = None,
    agent_transport: httpx.AsyncBaseTransport | None = None,
    mailer: Mailer | None = None,
    microsoft_transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    """Build the app; agent_transport, mailer and microsoft_transport are only passed by tests (fakes, no network)."""
    settings = settings or get_settings()
    mailer = mailer or SmtpMailer.from_settings(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = make_engine(settings.database_url)
        app.state.settings = settings
        app.state.sessionmaker = make_sessionmaker(engine)
        app.state.login_limiter = LoginRateLimiter()
        app.state.reset_limiter = LoginRateLimiter(RESET_REQUESTS_PER_HOUR, 60 * 60, TOO_MANY_RESETS)
        app.state.mailer = mailer
        app.state.agent = AgentClient(
            settings.agent_url, settings.agent_token, settings.agent_timeout, transport=agent_transport
        )
        app.state.catalog = ServiceCatalog(app.state.agent)
        app.state.insights = InsightsService(
            app.state.sessionmaker,
            app.state.agent,
            ttl_hours=settings.insights_ttl_hours,
            retry_minutes=settings.insights_retry_minutes,
            timeout=settings.insights_timeout,
        )
        app.state.notifications = NotificationService(app.state.insights, WeeklySchedule(settings.timezone))
        microsoft_http = httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=5.0), transport=microsoft_transport)
        # Both stay None without the MS_* variables: connecting answers 503 and nothing is checked.
        app.state.microsoft = app.state.briefings = None
        if settings.microsoft_configured:
            oauth = MicrosoftOAuth(
                settings.ms_authority,
                settings.ms_client_id,
                settings.ms_client_secret,
                f'{settings.public_url}/api/microsoft/callback',
                microsoft_http,
            )
            graph, cipher = GraphClient(settings.graph_url, microsoft_http), TokenCipher(settings.ms_token_key)
            app.state.microsoft = MicrosoftConnections(oauth, graph, cipher)
            app.state.briefings = BriefingWatcher(
                app.state.sessionmaker,
                app.state.catalog,
                app.state.agent,
                oauth,
                graph,
                cipher,
                interval_minutes=settings.briefing_interval_minutes,
            )
            if settings.briefing_watch_on_startup:
                app.state.briefings.start()
        if settings.insights_refresh_on_startup:
            await app.state.insights.refresh_if_stale()
        try:
            yield
        finally:
            await app.state.insights.aclose()
            if app.state.briefings is not None:
                await app.state.briefings.aclose()
            await microsoft_http.aclose()
            await app.state.agent.aclose()
            await engine.dispose()

    app = FastAPI(title='SMILE Backend', lifespan=lifespan)
    # Frontend und API laufen über dieselbe Origin (Vite-Proxy bzw. nginx) – daher kein CORS nötig.
    app.add_middleware(OriginCheckMiddleware, allowed_origins=settings.allowed_origins)

    app.include_router(auth.router)
    app.include_router(me.router)
    app.include_router(chat.router)
    app.include_router(conversations.router)
    app.include_router(insights.router)
    app.include_router(notifications.router)
    app.include_router(invitations.router)
    app.include_router(admin.router)
    app.include_router(microsoft.router)
    app.include_router(briefings.router)

    @app.get('/api/health')
    async def health() -> dict:
        return {'status': 'ok'}

    @app.get('/api/services', response_model=list[ServiceInfo])
    async def services(user: CurrentUser, db: DbSession) -> list[ServiceInfo]:
        """List every data source with its availability and whether the current user may use it."""
        await db.commit()  # end the login read transaction and free the connection before calling the agent
        catalog = await app.state.catalog.refresh()  # live availability; empty if the agent was never reachable
        access = ServiceAccess(catalog)
        return [
            ServiceInfo(
                id=entry.id,
                label=entry.label,
                reads=entry.reads,
                available=entry.available,
                granted=access.is_granted(user, entry.id),
                category=entry.category,
            )
            for entry in catalog
        ]

    @app.exception_handler(MailError)
    async def mail_failed(request: Request, exc: MailError) -> JSONResponse:
        """Answer every failed mail with 503 and the German message, so endpoints need no try/except."""
        return JSONResponse({'detail': str(exc)}, status_code=503)

    return app


app = create_app()
