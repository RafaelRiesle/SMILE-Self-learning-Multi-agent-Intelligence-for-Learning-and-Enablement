# AGENTS.md – agent/

Internal agent service: a FastAPI app that runs Pydantic AI runs and holds the MCP connections.
Only the backend calls it (header `X-Agent-Token`). Python 3.13, uv, Pydantic AI 2.x.

## Commands (in `agent/`)

```bash
uv sync
uv run pytest                                   # no network, no API key
uv run ty check && uv run ruff check . && uv run ruff format --check .
SMILE_MODEL=test uv run uvicorn agent_service.main:app --reload --port 8001   # start without API key
cp .env.example .env                            # for real models: set DEEPSEEK_API_KEY
uv run python -m agent_service.check_mcp jira   # check an MCP connection, no LLM call
```

`check_mcp` needs a reachable MCP server, locally e.g.
`docker compose -f docker-compose.yaml -f docker-compose.dev.yaml up -d mcp-jira` (repo root) and
`SMILE_MCP_JIRA=http://localhost:9001/mcp`. <!-- TODO prüfen -->

## Rules

- `agent_service/schemas.py` is the contract with the backend. When it changes, update
  `backend/app/agent_client.py` and the `FakeAgent` in `backend/tests/conftest.py`;
  `backend/tests/contracts/` checks both against this file and `insights.py` on every PR.
- Agent instances are created in or injected into `create_app`; no module-level agents.
- MCP toolsets are passed per request via `ask(toolsets=...)`.
- Security rules for instructions and enabled services: root `AGENTS.md`, "Boundaries".

## If-then

**New agent tool**
1. Test in `tests/tools/test_<topic>.py`: behavior of the method plus "model sees the tool".
2. Class in `agent_service/tools/<topic>.py`; every tool method is typed and has a precise
   docstring, because the docstring is the tool description for the LLM.
3. Register it (ADR 0002): a static tool without user context (e.g. `CalendarTools`) once in
   `_build` via `Agent(..., toolsets=[...])`; a tool that depends on the user or their enabled
   services per request via `ask(toolsets=...)`, like the MCP toolsets.

**New agent**
1. Test in `tests/agents/test_<name>.py` with `FunctionModel`.
2. Class `<Name>Agent(BaseAgent[<Deps>, <Output>])` in `agents/<name>.py`; override only `_build`.
3. Prompt in `instructions.py`, output schema as a Pydantic model, own tools in `tools/`.
4. Create it in `create_app` and make it injectable as a parameter.

**New MCP service** (service catalog, ADR 0005; AGALL-127 to 129 shorten this further)
1. Agent: one `ServiceSpec` in `SERVICE_CATALOG` (`agent_service/catalog.py`) with `id`, `name`, `llm_label`,
   `category` (the ADR 0003 classification) and `url_setting`. Keep the safe defaults; setting `namespaced`,
   `server_instructions`, `read_only_service` or `read_only_allowlist` is "Ask first" (root `AGENTS.md`).
2. Agent: field `mcp_<id>` in `Settings` (`settings.py`) and `SMILE_MCP_<ID>` in `.env.example`; Compose variable
   and the service's own container in `docker-compose.yaml` (ask first).
3. Contract: the id in `SERVICE_IDS` in `agent_service/schemas.py` and `backend/app/schemas.py`; for work data also
   in `WORK_DATA_SERVICES` (backend) and `WORK_DATA_IDS` (`frontend/src/data/connectedServices.js`).
4. Backend `SERVICE_LABELS` (`backend/app/access.py`) and frontend `CONNECTED_SERVICES`
   (`frontend/src/data/connectedServices.js`).

`make check-contracts` names every id list that is missing the id; the agent's `tests/test_catalog.py` names a
missing `Settings` field. Compose is not checked.
`settings.py`, `SMILE_MCP_<ID>` and its own container in `docker-compose.yaml` (ask first).
`make check-contracts` names every id list above that is missing the id; `settings.py` and Compose are not checked.

## Tests

- Replace the model: `SmileAgent(FunctionModel(...))` or `TestModel()`, injected via
  `create_app(..., smile_agent=...)`; for a single test use `agent.override(model=...)`.
- MCP servers run in-process as `FastMCP` in `tests/conftest.py`: a tool with `readOnlyHint` is
  visible, one without is not. Add new MCP cases there.
- Async tests: `pytestmark = pytest.mark.anyio` (fixture `anyio_backend` is in `conftest.py`).

## Example (class + test)

```python
# agent_service/tools/calendar.py
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date

from pydantic_ai import FunctionToolset


@dataclass(frozen=True)
class CalendarWeek:
    """Identify one ISO calendar week."""

    year: int
    week: int


class CalendarTools:
    """Provide date facts the model cannot compute reliably."""

    def __init__(self, today: Callable[[], date] = date.today) -> None:
        """Store the clock so tests can fix the date."""
        self._today = today

    def current_week(self) -> CalendarWeek:
        """Return the ISO calendar week of today, e.g. for 'Was steht diese KW an?'."""
        year, week, _ = self._today().isocalendar()
        return CalendarWeek(year=year, week=week)

    def toolset(self) -> FunctionToolset:
        """Expose the public methods as agent tools."""
        return FunctionToolset([self.current_week])
```

```python
# tests/tools/test_calendar.py
from datetime import date

from pydantic_ai import Agent
from pydantic_ai.models.test import TestModel

from agent_service.tools.calendar import CalendarTools, CalendarWeek


def test_current_week_on_new_year_returns_previous_iso_year() -> None:
    tools = CalendarTools(today=lambda: date(2027, 1, 1))
    assert tools.current_week() == CalendarWeek(year=2026, week=53)


def test_toolset_exposes_current_week_to_model() -> None:
    model = TestModel()
    Agent(model, toolsets=[CalendarTools().toolset()]).run_sync('KW?')
    params = model.last_model_request_parameters
    assert params is not None and [t.name for t in params.function_tools] == ['current_week']
```
