"""
MCP-Verbindung eines Dienstes prüfen – OHNE LLM (kostet nichts), ohne Backend/Frontend.

Zeigt, ob der Server erreichbar ist (inkl. API-Key) und welche Tools der Agent davon sieht –
und welche der Read-only-Filter wegnimmt.

In Docker:   docker compose exec agent python -m agent_service.check_mcp artificial_analysis
Lokal:       uv run python -m agent_service.check_mcp artificial_analysis        (im Ordner agent/)
"""

import asyncio
import sys

from pydantic_ai import Agent
from pydantic_ai.messages import ModelMessage, ModelResponse, TextPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from .mcp_registry import SERVICE_NAMES, build_toolset
from .settings import get_settings, mcp_headers


async def visible_tools(toolset) -> list[str]:
    """Ein Schein-Run mit FunctionModel: liefert die Tool-Namen, die das Modell angeboten bekäme."""
    seen: list[str] = []

    def fake_model(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        seen.extend(t.name for t in info.function_tools)
        return ModelResponse(parts=[TextPart('ok')])

    await Agent(FunctionModel(fake_model)).run('Tools auflisten', toolsets=[toolset])
    return seen


async def main(service_id: str) -> int:
    settings = get_settings()
    target = settings.mcp_targets().get(service_id)
    if service_id not in SERVICE_NAMES:
        print(f'✗ Unbekannter Dienst: {service_id}. Möglich: {", ".join(SERVICE_NAMES)}')
        return 1
    if not target:
        print(f'✗ {SERVICE_NAMES[service_id]} ist nicht eingerichtet (SMILE_MCP_{service_id.upper()} ist leer).')
        return 1

    headers = mcp_headers(settings).get(service_id)
    print(f'Server: {target}')
    print(f'Header: {", ".join(headers) if headers else "keine (kein API-Key gesetzt)"}')

    try:
        all_tools = await visible_tools(build_toolset(service_id, target, read_only=False, headers=headers))
        allowed = await visible_tools(build_toolset(service_id, target, read_only=True, headers=headers))
    except BaseException as exc:  # noqa: BLE001
        if isinstance(exc, KeyboardInterrupt):
            raise
        inner = exc.exceptions[0] if isinstance(exc, BaseExceptionGroup) and exc.exceptions else exc
        print(f'✗ Verbindung fehlgeschlagen: {type(inner).__name__}: {inner}')
        print('  Tipp: URL, API-Key sowie Header-Name/-Präfix (AA_AUTH_HEADER/AA_AUTH_PREFIX) prüfen.')
        return 1

    print(f'✓ Verbunden – {len(all_tools)} Tools vom Server:')
    for name in all_tools:
        mark = '✓' if name in allowed else '✗ (vom Read-only-Filter entfernt)'
        print(f'  {mark} {name}')
    if settings.mcp_read_only and not allowed:
        print('⚠ Der Agent sieht KEIN Tool. READ_ONLY_SERVICES bzw. READ_ONLY_ALLOWLIST in mcp_registry.py prüfen.')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else 'artificial_analysis')))
