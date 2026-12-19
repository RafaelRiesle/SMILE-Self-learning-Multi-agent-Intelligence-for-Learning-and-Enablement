"""ServiceAccess: public sources always, work data sources only with a grant (no database needed)."""

import pytest

from app.access import ServiceAccess
from app.catalog import CatalogEntry
from app.models import User, UserService, UserServiceGrant
from app.schemas import ServiceId, WorkDataServiceId


def entry(service_id: ServiceId, label: str, category: str = 'work_data') -> CatalogEntry:
    """Build one catalog entry as the agent would report it."""
    return CatalogEntry.model_validate(
        {'id': service_id, 'label': label, 'reads': f'Inhalte aus {label}', 'available': True, 'category': category}
    )


# The agent's catalog as the tests expect it; its order is the order of sources in messages.
CATALOG = [
    entry('artificial_analysis', 'Artificial Analysis', 'public'),
    entry('outlook', 'Outlook'),
    entry('calendar', 'Kalender'),
    entry('jira', 'Jira'),
    entry('confluence', 'Confluence'),
]


def make_user(enabled: list[ServiceId], granted: list[WorkDataServiceId]) -> User:
    """Build an unsaved user with switched-on services and grants."""
    return User(
        services=[UserService(service_id=s) for s in enabled],
        grants=[UserServiceGrant(service_id=s) for s in granted],
    )


def test_is_granted_public_source_without_grant_is_true() -> None:
    assert ServiceAccess(CATALOG).is_granted(make_user([], []), 'artificial_analysis') is True


def test_is_granted_work_data_depends_on_grant() -> None:
    user = make_user([], ['jira'])
    assert ServiceAccess(CATALOG).is_granted(user, 'jira') is True
    assert ServiceAccess(CATALOG).is_granted(user, 'confluence') is False


def test_usable_drops_switched_on_sources_without_grant() -> None:
    user = make_user(['artificial_analysis', 'confluence', 'jira'], ['confluence'])
    assert ServiceAccess(CATALOG).usable(user) == ['artificial_analysis', 'confluence']


def test_ungranted_returns_label_order_without_duplicates() -> None:
    user = make_user([], ['calendar'])
    requested: list[ServiceId] = ['jira', 'artificial_analysis', 'outlook', 'jira', 'calendar']
    assert ServiceAccess(CATALOG).ungranted(user, requested) == ['outlook', 'jira']


@pytest.mark.parametrize(
    ('service_ids', 'names'),
    [
        (['jira'], 'Jira'),
        (['jira', 'confluence'], 'Jira und Confluence'),
        (['outlook', 'calendar', 'jira'], 'Outlook, Kalender und Jira'),
    ],
)
def test_missing_grant_message_names_every_source(service_ids: list[ServiceId], names: str) -> None:
    assert (
        ServiceAccess(CATALOG).missing_grant_message(service_ids)
        == f'Für {names} fehlt dir die Freigabe. Frag einen Admin.'
    )


def test_missing_grant_message_without_sources_raises() -> None:
    with pytest.raises(ValueError, match='empty'):
        ServiceAccess(CATALOG).missing_grant_message([])


def test_is_granted_source_missing_from_catalog_needs_grant() -> None:
    user = make_user([], ['jira'])
    assert ServiceAccess([]).is_granted(user, 'artificial_analysis') is False
    assert ServiceAccess([]).is_granted(user, 'jira') is True


def test_is_granted_backend_work_data_source_needs_grant_even_if_catalog_says_public() -> None:
    catalog = [entry('jira', 'Jira', 'public')]
    assert ServiceAccess(catalog).is_granted(make_user([], []), 'jira') is False


def test_ungranted_includes_sources_missing_from_catalog() -> None:
    requested: list[ServiceId] = ['jira', 'artificial_analysis', 'jira']
    assert ServiceAccess([]).ungranted(make_user([], []), requested) == ['jira', 'artificial_analysis']


def test_missing_grant_message_without_label_uses_id() -> None:
    assert ServiceAccess([]).missing_grant_message(['jira']) == 'Für jira fehlt dir die Freigabe. Frag einen Admin.'
