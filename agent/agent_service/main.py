"""
Agent-Service: führt PydanticAI-Runs aus und hält die MCP-Verbindungen.

Nur intern erreichbar (Docker-Netz), Aufrufer ist ausschließlich das Backend:
  POST /run        Prompt + Profil + Dienste + Verlauf  ->  Antwort + neue Verlaufs-Nachrichten
  POST /insights   Home-Überblick aus Artificial Analysis (Modelle je Einsatzzweck + Meldungen)
  POST /briefings  summary and AI recommendation per new mail or appointment (ADR 0006, no tools)
  GET  /services   welche MCP-Dienste es gibt, ob sie erreichbar sind und ihre Kategorie (ADR 0003)
  GET  /health

Der Service ist zustandslos: Verläufe speichert das Backend in PostgreSQL.

Start lokal:  uv run uvicorn agent_service.main:app --reload --port 8001
"""

import asyncio
import logging
import secrets
from contextlib import AsyncExitStack, asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic_ai.messages import ModelMessagesTypeAdapter

from .agents.briefing import BriefingAgent, BriefingDeps
from .agents.features import FeaturesAgent
from .agents.insights import INSIGHTS_PROMPT, InsightsAgent
from .agents.smile import SmileAgent, SmileDeps
from .briefings import build_prompt
from .briefings import sanitize as sanitize_briefings
from .catalog import SERVICE_CATALOG
from .errors import model_error_message
from .insights import InsightsResult, sanitize
from .mcp_registry import McpRegistry, build_registry
from .schemas import BriefingRequest, BriefingResponse, RunRequest, RunResponse, ServiceInfo
from .settings import Settings, get_settings

log = logging.getLogger('smile.agent')


def create_app(
    settings: Settings | None = None,
    registry: McpRegistry | None = None,
    smile_agent: SmileAgent | None = None,
    insights_agent: InsightsAgent | None = None,
    features_agent: FeaturesAgent | None = None,
    briefing_agent: BriefingAgent | None = None,
) -> FastAPI:
    """Build the app; registry and agents are injectable for tests."""
    settings = settings or get_settings()
    smile = smile_agent or SmileAgent(settings.model)
    insights_ai = insights_agent or InsightsAgent(settings.insights_model or settings.model)
    features_ai = features_agent or FeaturesAgent(settings.insights_model or settings.model)
    briefing_ai = briefing_agent or BriefingAgent(settings.model)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.registry = registry or build_registry(settings)
        # MCP-Verbindungen einmal öffnen und offen halten (pro Run nur Referenzzähler)
        async with AsyncExitStack() as stack:
            for sid, toolset in list(app.state.registry.toolsets.items()):
                try:
                    await stack.enter_async_context(toolset)
                    log.info('MCP-Dienst verbunden: %s', sid)
                except Exception:  # noqa: BLE001 – ein defekter Dienst soll den Agent nicht stoppen
                    log.exception('MCP-Dienst nicht erreichbar, wird deaktiviert: %s', sid)
                    app.state.registry.mark_unavailable(sid)
            yield

    app = FastAPI(title='SMILE Agent (intern)', lifespan=lifespan, docs_url=None, redoc_url=None)

    def require_token(x_agent_token: Annotated[str | None, Header()] = None) -> None:
        if not x_agent_token or not secrets.compare_digest(x_agent_token, settings.agent_token):
            raise HTTPException(401, 'Ungültiges Agent-Token.')

    authorized = [Depends(require_token)]

    @app.get('/health')
    async def health() -> dict:
        return {'status': 'ok'}

    @app.get('/services', response_model=list[ServiceInfo], dependencies=authorized)
    async def services(request: Request) -> list[ServiceInfo]:
        available = set(request.app.state.registry.available)
        return [
            ServiceInfo(
                id=spec.id,
                label=spec.name,
                reads=spec.reads,
                available=spec.id in available,
                category=spec.category,
            )
            for spec in SERVICE_CATALOG
        ]

    @app.post('/run', response_model=RunResponse, dependencies=authorized)
    async def run(body: RunRequest, request: Request):
        registry: McpRegistry = request.app.state.registry
        active = registry.active_services(body.enabled_services)
        history = ModelMessagesTypeAdapter.validate_python(body.history)
        try:
            result = await smile.ask(
                body.prompt,
                deps=SmileDeps(profile=body.profile, active_services=active),
                history=history,
                toolsets=registry.toolsets_for(active),  # nur die eingeschalteten MCP-Dienste
            )
        except Exception as exc:  # noqa: BLE001
            log.exception('Agent-Run fehlgeschlagen')
            return JSONResponse({'detail': model_error_message(exc)}, status_code=502)

        answer = result.output
        return RunResponse(
            **answer.model_dump(),
            active_services=active,
            new_messages=ModelMessagesTypeAdapter.dump_python(result.new_messages(), mode='json'),
        )

    @app.post('/insights', response_model=InsightsResult, dependencies=authorized)
    async def insights(request: Request):
        registry: McpRegistry = request.app.state.registry
        toolset = registry.get('artificial_analysis')
        if toolset is None:
            detail = (
                'Artificial Analysis ist im Agent nicht verbunden (AA_MCP_URL/AA_API_KEY prüfen, '
                'Details im Agent-Log oder mit: python -m agent_service.check_mcp artificial_analysis).'
            )
            return JSONResponse({'detail': detail}, status_code=409)
        # Two runs side by side: Microsoft Learn is optional, and its errors never break models and news.
        features_run = asyncio.create_task(features_ai.find(registry.get('microsoft_learn')))
        try:
            result = await insights_ai.ask(INSIGHTS_PROMPT, deps=None, toolsets=[toolset])
            return sanitize(result.output, await features_run)
        except Exception as exc:  # noqa: BLE001
            log.exception('Insights-Run fehlgeschlagen')
            return JSONResponse({'detail': model_error_message(exc)}, status_code=502)
        finally:
            # Also on a cancelled request (a BaseException), so no orphaned run keeps calling the model.
            features_run.cancel()

    @app.post('/briefings', response_model=BriefingResponse, dependencies=authorized)
    async def briefings(body: BriefingRequest) -> BriefingResponse | JSONResponse:
        """Summarize new mails and appointments in one model call; the model gets no tools (untrusted text)."""
        try:
            result = await briefing_ai.ask(build_prompt(body.items), deps=BriefingDeps(profile=body.profile))
        except Exception as exc:  # noqa: BLE001 – log the type only: the text may quote mail content
            log.warning('Briefing-Run fehlgeschlagen (%s)', type(exc).__name__)
            return JSONResponse({'detail': model_error_message(exc)}, status_code=502)
        return sanitize_briefings(result.output, body.items)

    return app


app = create_app()
