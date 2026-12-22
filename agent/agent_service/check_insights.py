"""
Home-Überblick einmal direkt im Agent erstellen – MIT LLM (kostet ein paar Cent), ohne Backend/Frontend.

Zeigt, welche Artificial-Analysis-Tools der Agent aufgerufen hat und was dabei herauskommt. Ist Microsoft Learn
eingerichtet, sucht ein zweiter Lauf neue Microsoft-365-Funktionen (noch ein LLM-Aufruf).

In Docker:   docker compose exec agent python -m agent_service.check_insights
Lokal:       uv run python -m agent_service.check_insights        (im Ordner agent/)
"""

import asyncio
import json
import sys

from pydantic_ai.messages import ToolCallPart

from .agents.features import FeaturesAgent
from .agents.insights import INSIGHTS_PROMPT, InsightsAgent
from .errors import model_error_message
from .insights import sanitize
from .mcp_registry import build_registry
from .settings import get_settings


async def main() -> int:
    settings = get_settings()
    registry = build_registry(settings)
    toolset = registry.get('artificial_analysis')
    if toolset is None:
        print('✗ Artificial Analysis ist nicht eingerichtet (SMILE_MCP_ARTIFICIAL_ANALYSIS bzw. AA_MCP_URL leer).')
        return 1

    print(f'Modell: {settings.insights_model or settings.model}')
    print('Erstelle Überblick … (kann bis zu einer Minute dauern)')
    try:
        async with toolset:
            result = await InsightsAgent(settings.insights_model or settings.model).ask(
                INSIGHTS_PROMPT, deps=None, toolsets=[toolset]
            )
    except BaseException as exc:  # noqa: BLE001
        if isinstance(exc, KeyboardInterrupt):
            raise
        inner = exc.exceptions[0] if isinstance(exc, BaseExceptionGroup) and exc.exceptions else exc
        message = model_error_message(inner)
        print(f'✗ {message}')
        print(f'  Technisch: {type(inner).__name__}: {inner}')
        if message.startswith('SMILE konnte'):  # kein Modell-Problem -> vermutlich die MCP-Verbindung
            print('  Tipp: MCP-Verbindung prüfen: python -m agent_service.check_mcp artificial_analysis')
        return 1

    calls = [p.tool_name for m in result.all_messages() for p in getattr(m, 'parts', []) if isinstance(p, ToolCallPart)]
    # Alles außer dem Ausgabe-Tool (final_result…) stammt vom Artificial-Analysis-MCP – nur dieses Toolset ist aktiv
    aa_calls = [c for c in calls if not c.startswith('final_result')]
    print(f'Aufgerufene Artificial-Analysis-Tools: {", ".join(aa_calls) or "KEINE"}')

    learn = registry.get('microsoft_learn')
    if learn is None:
        print('Microsoft Learn ist nicht eingerichtet (SMILE_MCP_MICROSOFT_LEARN leer) – keine Funktionen.')
        features = None
    else:
        print('Suche neue Microsoft-365-Funktionen …')
        try:
            async with learn:
                features = await FeaturesAgent(settings.insights_model or settings.model).find(learn)
        except Exception as exc:  # noqa: BLE001 – Learn unreachable: still show the overview without features
            print(f'  Technisch: {type(exc).__name__}: {exc}')
            features = None
        if features is None:
            print('⚠ Microsoft Learn: Lauf fehlgeschlagen (Details im Log) – Funktionen bleiben leer.')

    output = sanitize(result.output, features)
    print(json.dumps(output.model_dump(), indent=2, ensure_ascii=False))

    if not aa_calls:
        print('⚠ Das Modell hat keine Artificial-Analysis-Tools genutzt – die Werte stammen nicht aus den Daten.')
        return 1
    if not output.models:
        print('⚠ Keine Modelle im Ergebnis – die Startseite zeigt dann weiter die Beispieldaten.')
        return 1
    print(f'✓ {len(output.models)} Modelle – so erscheint es auf der Startseite.')
    return 0


if __name__ == '__main__':
    sys.exit(asyncio.run(main()))
