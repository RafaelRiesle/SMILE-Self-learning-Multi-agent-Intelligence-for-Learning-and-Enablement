"""ServiceCatalog: the agent's service catalog, cached in the backend (no database needed)."""

import asyncio

import httpx

from app.agent_client import AgentClient
from app.catalog import ServiceCatalog

ENTRIES = [
    {'id': 'jira', 'label': 'Jira', 'available': True, 'category': 'work_data'},
    {'id': 'artificial_analysis', 'label': 'Artificial Analysis', 'available': False, 'category': 'public'},
]


class Agent:
    """Answer GET /services like the agent; `down` makes it unreachable."""

    def __init__(self, entries: list[dict]) -> None:
        """Start reachable with the given catalog."""
        self.entries = entries
        self.calls = 0
        self.down = False

    def handler(self, request: httpx.Request) -> httpx.Response:
        """Count the call and return the catalog, or fail like a stopped container."""
        self.calls += 1
        if self.down:
            raise httpx.ConnectError('Agent ist aus')
        return httpx.Response(200, json=self.entries)


class Clock:
    """A clock the test moves forward by hand."""

    def __init__(self) -> None:
        """Start at zero seconds."""
        self.now = 0.0

    def __call__(self) -> float:
        """Return the current time in seconds."""
        return self.now


def make_catalog(agent: Agent, clock: Clock) -> ServiceCatalog:
    """Build a catalog that talks to the fake agent, caches for 300 s and retries a failed call after 30 s."""
    client = AgentClient('http://agent', 'test-token', 5, transport=httpx.MockTransport(agent.handler))
    return ServiceCatalog(client, ttl=300, retry_after=30, clock=clock)


def test_entries_come_from_the_agent() -> None:
    entries = asyncio.run(make_catalog(Agent(ENTRIES), Clock()).entries())
    assert [(e.id, e.label, e.category, e.available) for e in entries] == [
        ('jira', 'Jira', 'work_data', True),
        ('artificial_analysis', 'Artificial Analysis', 'public', False),
    ]


def test_entries_are_cached_until_the_ttl_expires() -> None:
    agent, clock = Agent(ENTRIES), Clock()
    catalog = make_catalog(agent, clock)

    async def scenario() -> None:
        await catalog.entries()
        clock.now = 299
        await catalog.entries()
        assert agent.calls == 1
        clock.now = 300
        await catalog.entries()
        assert agent.calls == 2

    asyncio.run(scenario())


def test_refresh_always_asks_the_agent() -> None:
    agent = Agent(ENTRIES)
    catalog = make_catalog(agent, Clock())

    async def scenario() -> None:
        await catalog.refresh()
        await catalog.refresh()

    asyncio.run(scenario())
    assert agent.calls == 2


def test_agent_down_keeps_the_last_entries() -> None:
    agent, clock = Agent(ENTRIES), Clock()
    catalog = make_catalog(agent, clock)

    async def scenario() -> list[str]:
        await catalog.entries()
        agent.down = True
        clock.now = 301
        return [e.id for e in await catalog.entries()]

    assert asyncio.run(scenario()) == ['jira', 'artificial_analysis']


def test_agent_down_marks_the_last_entries_unavailable() -> None:
    agent = Agent(ENTRIES)
    catalog = make_catalog(agent, Clock())

    async def scenario() -> list[bool]:
        await catalog.refresh()
        agent.down = True
        return [e.available for e in await catalog.refresh()]

    assert asyncio.run(scenario()) == [False, False]


def test_agent_down_without_entries_returns_empty_list() -> None:
    agent = Agent(ENTRIES)
    agent.down = True
    assert asyncio.run(make_catalog(agent, Clock()).entries()) == []


def test_agent_down_is_asked_again_after_retry_time() -> None:
    agent, clock = Agent(ENTRIES), Clock()
    agent.down = True
    catalog = make_catalog(agent, clock)

    async def scenario() -> None:
        await catalog.entries()
        clock.now = 29
        await catalog.entries()
        assert agent.calls == 1
        clock.now = 30
        agent.down = False
        assert [e.id for e in await catalog.entries()] == ['jira', 'artificial_analysis']
        assert agent.calls == 2

    asyncio.run(scenario())


def test_unknown_service_id_is_skipped() -> None:
    entries = [*ENTRIES, {'id': 'wiki', 'label': 'Wiki', 'available': True, 'category': 'public'}]
    ids = [e.id for e in asyncio.run(make_catalog(Agent(entries), Clock()).entries())]
    assert ids == ['jira', 'artificial_analysis']
