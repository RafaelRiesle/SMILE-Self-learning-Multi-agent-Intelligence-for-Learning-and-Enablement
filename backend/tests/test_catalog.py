"""ServiceCatalog: the agent's service catalog, cached in the backend (no database needed)."""

import asyncio

import httpx
import pytest

from app.agent_client import AgentClient
from app.catalog import ServiceCatalog

ENTRIES = [
    {
        'id': 'jira',
        'label': 'Jira',
        'reads': 'Tickets aus deinen Projekten',
        'available': True,
        'category': 'work_data',
    },
    {
        'id': 'artificial_analysis',
        'label': 'Artificial Analysis',
        'reads': 'Öffentliche Modellbewertungen',
        'available': False,
        'category': 'public',
    },
]


class Agent:
    """Answer GET /services like the agent; `down` makes it unreachable, `answer` replaces the reply."""

    def __init__(self, entries: list[dict]) -> None:
        """Start reachable with the given catalog."""
        self.entries = entries
        self.calls = 0
        self.down = False
        self.answer: httpx.Response | None = None
        self.read_timeouts: list[float | None] = []
        self.gate: asyncio.Event | None = None  # when set, every answer waits until the test opens it

    async def handler(self, request: httpx.Request) -> httpx.Response:
        """Count the call and return the catalog, or fail like a stopped container."""
        self.calls += 1
        self.read_timeouts.append(request.extensions['timeout']['read'])
        await asyncio.sleep(0)  # let concurrent callers run, like a real network call
        if self.gate:
            await self.gate.wait()
        if self.down:
            raise httpx.ConnectError('Agent ist aus')
        return self.answer or httpx.Response(200, json=self.entries)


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
    client = AgentClient('http://agent', 'test-token', 120, transport=httpx.MockTransport(agent.handler))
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
    entries = [*ENTRIES, {'id': 'wiki', 'label': 'Wiki', 'reads': 'Seiten', 'available': True, 'category': 'public'}]
    ids = [e.id for e in asyncio.run(make_catalog(Agent(entries), Clock()).entries())]
    assert ids == ['jira', 'artificial_analysis']


def test_concurrent_callers_share_one_agent_call() -> None:
    agent = Agent(ENTRIES)
    catalog = make_catalog(agent, Clock())

    async def scenario() -> None:
        await asyncio.gather(catalog.entries(), catalog.entries(), catalog.entries())

    asyncio.run(scenario())
    assert agent.calls == 1


def test_agent_is_asked_with_a_short_timeout() -> None:
    agent = Agent(ENTRIES)
    asyncio.run(make_catalog(agent, Clock()).entries())
    assert agent.read_timeouts == [5]


@pytest.mark.parametrize(
    'answer',
    [
        httpx.Response(200, text='kein JSON'),
        httpx.Response(200, json={'id': 'jira'}),
        httpx.Response(200, json=['jira']),
    ],
)
def test_malformed_answer_counts_as_agent_down(answer: httpx.Response) -> None:
    agent = Agent(ENTRIES)
    agent.answer = answer
    assert asyncio.run(make_catalog(agent, Clock()).entries()) == []


def test_fresh_entries_do_not_wait_for_a_running_refresh() -> None:
    agent = Agent(ENTRIES)
    catalog = make_catalog(agent, Clock())

    async def scenario() -> list[str]:
        await catalog.entries()
        agent.gate = asyncio.Event()
        refresh = asyncio.create_task(catalog.refresh())
        await asyncio.sleep(0)  # the refresh now holds the lock and waits for the agent
        entries = await asyncio.wait_for(catalog.entries(), timeout=1)
        agent.gate.set()
        await refresh
        return [e.id for e in entries]

    assert asyncio.run(scenario()) == ['jira', 'artificial_analysis']


def test_error_answer_with_a_json_list_counts_as_agent_down() -> None:
    agent = Agent(ENTRIES)
    agent.answer = httpx.Response(503, json=['kaputt'])
    assert asyncio.run(make_catalog(agent, Clock()).entries()) == []


@pytest.mark.parametrize('reads', ['', 'x' * 121])
def test_entry_with_empty_or_too_long_reads_is_skipped(reads: str) -> None:
    entries = [{**ENTRIES[0], 'reads': reads}, ENTRIES[1]]
    ids = [e.id for e in asyncio.run(make_catalog(Agent(entries), Clock()).entries())]
    assert ids == ['artificial_analysis']
