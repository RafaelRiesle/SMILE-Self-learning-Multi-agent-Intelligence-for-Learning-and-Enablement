"""
HTTP-Client für den Agent-Service (Container „agent").

Gegenstück: agent/agent_service/schemas.py (RunRequest/RunResponse) – Änderungen dort hier nachziehen.
"""

from typing import Any

import httpx

from .schemas import ServiceId


class AgentError(Exception):
    """Der Agent hat geantwortet, aber mit einem Fehler (z. B. Modell-Anbieter nicht erreichbar)."""

    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


class AgentClient:
    def __init__(self, base_url: str, token: str, timeout: float, transport: httpx.AsyncBaseTransport | None = None):
        self._http = httpx.AsyncClient(
            base_url=base_url,
            headers={'X-Agent-Token': token},
            timeout=httpx.Timeout(timeout, connect=5.0),
            transport=transport,
        )

    async def aclose(self) -> None:
        await self._http.aclose()

    async def _request(self, method: str, path: str, **kwargs) -> Any:
        try:
            res = await self._http.request(method, path, **kwargs)
        except httpx.TimeoutException as exc:
            raise AgentError(504, 'SMILE hat nicht rechtzeitig geantwortet.') from exc
        except httpx.HTTPError as exc:
            raise AgentError(503, 'Der Agent-Service ist nicht erreichbar.') from exc
        if res.status_code >= 400:
            body = res.json() if 'json' in res.headers.get('content-type', '') else None
            detail = body.get('detail') if isinstance(body, dict) else None
            message = detail if isinstance(detail, str) else 'SMILE konnte gerade nicht antworten.'
            raise AgentError(502 if res.status_code != 401 else 500, message)
        return res.json()

    async def run(
        self, *, prompt: str, profile: dict, enabled_services: list[ServiceId], history: list[dict]
    ) -> dict[str, Any]:
        """-> { text, why, method, recommended_model, active_services, new_messages }"""
        body = {'prompt': prompt, 'profile': profile, 'enabled_services': enabled_services, 'history': history}
        return await self._request('POST', '/run', json=body)

    async def services(self, timeout: float | None = None) -> list[dict[str, Any]]:
        """Return the agent's service catalog (GET /services); `timeout` overrides the read timeout."""
        kwargs = {'timeout': httpx.Timeout(timeout, connect=5.0)} if timeout else {}
        return await self._request('GET', '/services', **kwargs)

    async def insights(self, timeout: float | None = None) -> dict[str, Any]:
        """Home-Überblick aus Artificial Analysis -> { models: [...], news: [...] } (snake_case)."""
        kwargs = {'timeout': httpx.Timeout(timeout, connect=5.0)} if timeout else {}
        return await self._request('POST', '/insights', **kwargs)

    async def briefings(self, *, profile: dict, items: list[dict]) -> dict[str, Any]:
        """Ask for one summary and AI recommendation per new mail or appointment (POST /briefings, ADR 0006)."""
        return await self._request('POST', '/briefings', json={'profile': profile, 'items': items})
