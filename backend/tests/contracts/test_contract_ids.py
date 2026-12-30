"""Contract test: ID lists agree across backend, agent and frontend.

The `Literal` alias in backend/app/schemas.py is the reference; for service ids, which are checked strings
(ADR 0005), the `frozenset` constants SERVICE_IDS and WORK_DATA_SERVICES are. Agent files are read via ast
(for services: the catalog, from which the agent derives its names, labels and categories), frontend lists in
frontend/src/data/ via regex (for services: the e2e mock, the app loads them from the API). Every mismatch names
file and line.
"""

from collections.abc import Callable
from dataclasses import dataclass

import pytest

from app.routers.microsoft import SETTINGS_RETURN_PATH
from tests.contracts.readers import (
    REPO_ROOT,
    CatalogReader,
    FrontendIdReader,
    FrozensetReader,
    IdComparer,
    LiteralAliasReader,
    SourceIds,
)

BACKEND_SCHEMAS = REPO_ROOT / 'backend' / 'app' / 'schemas.py'
AGENT_SCHEMAS = REPO_ROOT / 'agent' / 'agent_service' / 'schemas.py'
AGENT_INSIGHTS = REPO_ROOT / 'agent' / 'agent_service' / 'insights.py'
AGENT_CATALOG = REPO_ROOT / 'agent' / 'agent_service' / 'catalog.py'
FRONTEND_DATA = REPO_ROOT / 'frontend' / 'src' / 'data'
# The app takes data sources from GET /api/services (AGALL-128); only its e2e mock still lists them.
FRONTEND_MOCK_API = REPO_ROOT / 'frontend' / 'e2e' / 'mockApi.js'


@dataclass(frozen=True)
class IdMapping:
    """One backend alias and every other place that must list exactly the same IDs."""

    alias: str
    counterparts: tuple[Callable[[], SourceIds], ...]
    # None: the Literal alias of this name in backend/app/schemas.py is the reference.
    reference: Callable[[], SourceIds] | None = None

    def read_reference(self) -> SourceIds:
        """Return the reference IDs every counterpart must match."""
        return self.reference() if self.reference else LiteralAliasReader(BACKEND_SCHEMAS).read(self.alias)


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
    IdMapping('AiExperience', (agent_alias('AiExperience'), frontend_ids('profileOptions.js', 'AI_EXPERIENCES'))),
    IdMapping(
        'ServiceId',
        (
            lambda: FrozensetReader(AGENT_SCHEMAS).read('SERVICE_IDS'),
            # The agent derives SERVICE_NAMES, SERVICE_CATEGORIES and SERVICE_LABELS from it (agent test_catalog.py).
            lambda: CatalogReader(AGENT_CATALOG).read('SERVICE_CATALOG'),
            lambda: FrontendIdReader(FRONTEND_MOCK_API).read_ids('SERVICES'),
        ),
        reference=lambda: FrozensetReader(BACKEND_SCHEMAS).read('SERVICE_IDS'),
    ),
    IdMapping(
        'WorkDataServiceId',
        (
            lambda: CatalogReader(AGENT_CATALOG).read_with('SERVICE_CATALOG', 'category', 'work_data'),
            lambda: FrontendIdReader(FRONTEND_MOCK_API).read_strings('WORK_DATA_SERVICES'),
        ),
        reference=lambda: FrozensetReader(BACKEND_SCHEMAS).read('WORK_DATA_SERVICES'),
    ),
    IdMapping('ServiceCategory', (agent_alias('ServiceCategory'),)),
    IdMapping('Rhythm', (frontend_ids('notificationOptions.js', 'RHYTHMS'),)),
    IdMapping('DetailLevel', (frontend_ids('notificationOptions.js', 'DETAIL_LEVELS'),)),
    IdMapping('Scenario', (frontend_ids('chatScenarios.js', 'CHAT_SCENARIOS'),)),
    IdMapping('AuditAction', ()),
    IdMapping('NotificationKind', ()),
    IdMapping('BriefingSource', (agent_alias('BriefingSource'),)),
    IdMapping('MicrosoftConnectionState', ()),
    IdMapping(
        'FeatureProduct',
        (
            lambda: LiteralAliasReader(AGENT_INSIGHTS).read('FeatureProduct'),
            lambda: FrontendIdReader(FRONTEND_DATA / 'homeContent.js').read_keys('PRODUCT_LABELS'),
        ),
    ),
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
    reference = mapping.read_reference()
    problems = [p for read in mapping.counterparts for p in IdComparer().mismatches(reference, read())]
    assert not problems, '\n'.join(problems)


def test_every_backend_alias_has_a_mapping() -> None:
    mapped = {m.alias for m in MAPPINGS}
    unmapped = [a for a in LiteralAliasReader(BACKEND_SCHEMAS).aliases() if a not in mapped]
    assert not unmapped, f'add these aliases from backend/app/schemas.py to MAPPINGS in this file: {unmapped}'


def test_work_data_service_ids_are_a_subset_of_service_ids() -> None:
    reader = FrozensetReader(BACKEND_SCHEMAS)
    service_ids = {v.value for v in reader.read('SERVICE_IDS').values}
    unknown = [f'{v.value} ({v.where})' for v in reader.read('WORK_DATA_SERVICES').values if v.value not in service_ids]
    assert not unknown, f'WORK_DATA_SERVICES values missing from SERVICE_IDS: {unknown}'


def test_briefing_sources_are_work_data_services() -> None:
    work_data = {v.value for v in FrozensetReader(BACKEND_SCHEMAS).read('WORK_DATA_SERVICES').values}
    sources = LiteralAliasReader(BACKEND_SCHEMAS).read('BriefingSource').values
    unknown = [f'{v.value} ({v.where})' for v in sources if v.value not in work_data]
    assert not unknown, f'BriefingSource values missing from WORK_DATA_SERVICES (ADR 0003): {unknown}'


def test_microsoft_callback_returns_to_existing_settings_section() -> None:
    # After the Microsoft sign-in the backend redirects to /einstellungen/<section>; the section must exist.
    prefix = '/einstellungen/'
    assert SETTINGS_RETURN_PATH.startswith(prefix)
    sections = {
        v.value for v in FrontendIdReader(FRONTEND_DATA / 'settingsItems.js').read_ids('SETTINGS_SECTIONS').values
    }
    assert SETTINGS_RETURN_PATH.removeprefix(prefix) in sections
