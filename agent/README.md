# SMILE – Agent-Service (PydanticAI + MCP)

Interner Dienst: Nur das Backend ruft ihn auf, geschützt mit `X-Agent-Token`. Er ist zustandslos. Den Verlauf bekommt er pro Aufruf vom Backend und gibt die neuen Nachrichten zurück.

| Endpunkt        | Zweck                                                                 |
| --------------- | --------------------------------------------------------------------- |
| `POST /run`     | `{prompt, profile, enabled_services, history}` → Antwort + `new_messages` |
| `GET /services` | welche MCP-Dienste konfiguriert und erreichbar sind                    |
| `GET /health`   | Healthcheck (ohne Token)                                               |

Der Vertrag steht in `agent_service/schemas.py`, sein Gegenstück im Backend ist `backend/app/agent_client.py`.

## Lokal starten (im Ordner `agent/`)

```bash
cp .env.example .env     # DEEPSEEK_API_KEY eintragen
uv sync
uv run uvicorn agent_service.main:app --reload --port 8001
uv run pytest            # ohne API-Key: Fake-Modell + In-Process-MCP-Server
```

## Was wo passiert

- **`agents/`:** je Agent eine Klasse, die `BaseAgent` erweitert und `ask()` bereitstellt (`SmileAgent`, `InsightsAgent`). Dynamische Instructions aus dem Profil werden bei jedem Run neu gebaut.
- **`instructions.py`:** Texte je Position, Antwortstil und Dienst. Das Profil kommt nur als IDs an, so landet kein Freitext in den Instructions.
- **`mcp_registry.py`:** je Dienst ein `MCPToolset`, mit Präfix (`jira_…`) und Nur-lesen-Filter (`readOnlyHint`). Pro Run bekommt der Agent nur die eingeschalteten Dienste.
- **`errors.py`:** verständliche Fehlermeldungen (API-Key, Guthaben, Verbindung …).
- **Modell:** Wechsel über `SMILE_MODEL`, z. B. `deepseek:deepseek-v4-pro` oder `deepseek:deepseek-flash`. `SMILE_MODEL=test` nutzt das Test-Modell von PydanticAI, das ohne Key Platzhalter liefert und alle Tools einmal aufruft. Praktisch zum Prüfen der MCP-Anbindung.
