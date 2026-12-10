"""
FastAPI-App für das SMILE-Frontend (Login, Profil, Verläufe). Die KI-Arbeit macht der Agent-Service.

  POST   /api/auth/login | /api/auth/logout   (accounts only from invitations, see below)
  GET    /api/me            PATCH /api/me          POST /api/methods/applied
  POST   /api/chat
  GET    /api/conversations GET/DELETE /api/conversations/{id}
  GET    /api/services      GET /api/health
  GET    /api/admin/users   PATCH /api/admin/users/{id}   (user management, admins only)
  GET    /api/insights      Home-Überblick aus Artificial Analysis
  POST   /api/auth/invitations/check | /api/auth/invitations/accept
  POST   /api/auth/password-reset | /api/auth/password-reset/confirm
  POST   /api/me/password   POST /api/me/delete
  GET/POST /api/admin/invitations   POST /api/admin/invitations/{id}/resend   DELETE /api/admin/invitations/{id}

Start lokal:  uv run alembic upgrade head && uv run uvicorn app.main:app --reload --port 8000
"""

import logging
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from .access import SERVICE_LABELS, ServiceAccess
from .agent_client import AgentClient, AgentError
from .db import DbSession, make_engine, make_sessionmaker
from .insights import InsightsService
from .mail import Mailer, MailError, SmtpMailer
from .password_reset import RESET_REQUESTS_PER_HOUR, TOO_MANY_RESETS
from .routers import admin, auth, chat, conversations, insights, invitations, me
from .schemas import WORK_DATA_SERVICES, ServiceInfo
from .security import CurrentUser, LoginRateLimiter, OriginCheckMiddleware
from .settings import Settings, get_settings

log = logging.getLogger('smile')


def create_app(
    settings: Settings | None = None,
    agent_transport: httpx.AsyncBaseTransport | None = None,
    mailer: Mailer | None = None,
) -> FastAPI:
    """Build the app; agent_transport and mailer are only passed by tests (fakes instead of network)."""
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
        app.state.insights = InsightsService(
            app.state.sessionmaker,
            app.state.agent,
            ttl_hours=settings.insights_ttl_hours,
            retry_minutes=settings.insights_retry_minutes,
            timeout=settings.insights_timeout,
        )
        if settings.insights_refresh_on_startup:
            await app.state.insights.refresh_if_stale()
        try:
            yield
        finally:
            await app.state.insights.aclose()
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
    app.include_router(invitations.router)
    app.include_router(admin.router)

    @app.get('/api/health')
    async def health() -> dict:
        return {'status': 'ok'}

    @app.get('/api/services', response_model=list[ServiceInfo])
    async def services(user: CurrentUser, db: DbSession) -> list[ServiceInfo]:
        """List every data source with its availability and whether the current user may use it."""
        access = ServiceAccess()
        granted = {sid: access.is_granted(user, sid) for sid in SERVICE_LABELS}
        await db.commit()  # end the login read transaction and free the connection before calling the agent
        try:
            available = {s['id'] for s in await app.state.agent.services() if s['available']}
        except AgentError:
            log.warning('Agent-Service nicht erreichbar – alle Dienste als nicht verfügbar gemeldet')
            available = set()
        return [
            ServiceInfo(
                id=sid,
                label=label,
                available=sid in available,
                granted=granted[sid],
                category='work_data' if sid in WORK_DATA_SERVICES else 'public',
            )
            for sid, label in SERVICE_LABELS.items()
        ]

    @app.exception_handler(MailError)
    async def mail_failed(request: Request, exc: MailError) -> JSONResponse:
        """Answer every failed mail with 503 and the German message, so endpoints need no try/except."""
        return JSONResponse({'detail': str(exc)}, status_code=503)

    return app


app = create_app()
