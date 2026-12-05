"""Contract test: ID lists agree across backend, agent and frontend.

The `Literal` alias in backend/app/schemas.py is the reference; agent aliases are read via ast, frontend lists
in frontend/src/data/ via regex. Every mismatch names file and line.
"""

from collections.abc import Callable
from dataclasses import dataclass

import pytest

from tests.contracts.readers import (
    REPO_ROOT,
    DictKeyReader,
    FrontendIdReader,
    IdComparer,
    LiteralAliasReader,
    SourceIds,
)

BACKEND_SCHEMAS = REPO_ROOT / 'backend' / 'app' / 'schemas.py'
BACKEND_ACCESS = REPO_ROOT / 'backend' / 'app' / 'access.py'
AGENT_SCHEMAS = REPO_ROOT / 'agent' / 'agent_service' / 'schemas.py'
AGENT_INSIGHTS = REPO_ROOT / 'agent' / 'agent_service' / 'insights.py'
FRONTEND_DATA = REPO_ROOT / 'frontend' / 'src' / 'data'


@dataclass(frozen=True)
class IdMapping:
    """One backend alias and every other place that must list exactly the same IDs."""

    alias: str
    counterparts: tuple[Callable[[], SourceIds], ...]


def agent_alias(alias: str) -> Callable[[], SourceIds]:
    """Read a Literal alias from agent/agent_service/schemas.py."""
    return lambda: LiteralAliasReader(AGENT_SCHEMAS).read(alias)


def frontend_ids(file: str, name: str) -> Callable[[], SourceIds]:
    """Read the `id: '…'` values of an exported list in frontend/src/data/."""
    return lambda: FrontendIdReader(FRONTEND_DATA / file).read_ids(name)


MAPPINGS = [
    IdMapping('Position', (agent_alias('Position'), frontend_ids('profileOptions.js', 'POSITIONS'))),
    IdMapping('AnswerStyle', (agent_alias('AnswerStyle'), frontend_ids('profileOptions.js', 'ANSWER_STYLES'))),
    IdMapping('Weekday', (agent_alias('Weekday'), frontend_ids('profileOptions.js', 'UPDATE_DAYS'))),
    IdMapping(
        'ServiceId',
        (
            agent_alias('ServiceId'),
            frontend_ids('connectedServices.js', 'CONNECTED_SERVICES'),
            # A ServiceId missing here would silently drop out of GET /api/services.
            lambda: DictKeyReader(BACKEND_ACCESS).read('SERVICE_LABELS'),
        ),
    ),
    IdMapping('Rhythm', (frontend_ids('notificationOptions.js', 'RHYTHMS'),)),
    IdMapping('DetailLevel', (frontend_ids('notificationOptions.js', 'DETAIL_LEVELS'),)),
    IdMapping('Scenario', (frontend_ids('chatScenarios.js', 'CHAT_SCENARIOS'),)),
    # Backend only here: frontend/e2e/contract.spec.js checks the work data IDs of the frontend against
    # openapi.json; test_work_data_service_ids_… checks the subset rule.
    IdMapping('WorkDataServiceId', ()),
    IdMapping('AuditAction', ()),
    IdMapping(
        'UseCase',
        (
            lambda: LiteralAliasReader(AGENT_INSIGHTS).read('UseCase'),
            lambda: FrontendIdReader(FRONTEND_DATA / 'homeContent.js').read_keys('USE_CASE_LABELS'),
        ),
    ),
]


@pytest.mark.parametrize('mapping', MAPPINGS, ids=lambda m: m.alias)
def test_ids_match_backend_alias_no_mismatch(mapping: IdMapping) -> None:
    reference = LiteralAliasReader(BACKEND_SCHEMAS).read(mapping.alias)
    problems = [p for read in mapping.counterparts for p in IdComparer().mismatches(reference, read())]
    assert not problems, '\n'.join(problems)


def test_every_backend_alias_has_a_mapping() -> None:
    mapped = {m.alias for m in MAPPINGS}
    unmapped = [a for a in LiteralAliasReader(BACKEND_SCHEMAS).aliases() if a not in mapped]
    assert not unmapped, f'add these aliases from backend/app/schemas.py to MAPPINGS in this file: {unmapped}'


def test_work_data_service_ids_are_a_subset_of_service_ids() -> None:
    reader = LiteralAliasReader(BACKEND_SCHEMAS)
    service_ids = {v.value for v in reader.read('ServiceId').values}
    unknown = [f'{v.value} ({v.where})' for v in reader.read('WorkDataServiceId').values if v.value not in service_ids]
    assert not unknown, f'WorkDataServiceId values missing from ServiceId: {unknown}'
