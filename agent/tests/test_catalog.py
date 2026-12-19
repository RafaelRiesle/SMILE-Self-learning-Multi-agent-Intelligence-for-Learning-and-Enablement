"""Tests for the service catalog in agent_service/catalog.py."""

from agent_service.catalog import SERVICE_CATALOG
from agent_service.instructions import SERVICE_LABELS
from agent_service.mcp_registry import (
    NAMESPACED_SERVICES,
    READ_ONLY_ALLOWLIST,
    READ_ONLY_SERVICES,
    SERVER_INSTRUCTIONS_SERVICES,
    SERVICE_CATEGORIES,
    SERVICE_NAMES,
)
from agent_service.schemas import SERVICE_IDS
from agent_service.settings import Settings


def test_catalog_ids_match_service_ids() -> None:
    assert {spec.id for spec in SERVICE_CATALOG} == SERVICE_IDS


def test_catalog_ids_are_unique() -> None:
    ids = [spec.id for spec in SERVICE_CATALOG]
    assert len(ids) == len(set(ids))


def test_catalog_settings_fields_exist() -> None:
    fields = set(Settings.model_fields)
    for spec in SERVICE_CATALOG:
        assert spec.url_setting in fields, spec.id
        if spec.auth:
            assert {spec.auth.key_setting, spec.auth.header_setting, spec.auth.prefix_setting} <= fields, spec.id


def test_only_public_sources_skip_read_only_filter() -> None:
    for spec in SERVICE_CATALOG:
        if spec.read_only_service:
            assert spec.category == 'public', spec.id


def test_service_names_and_labels_come_from_catalog() -> None:
    assert SERVICE_NAMES == {spec.id: spec.name for spec in SERVICE_CATALOG}
    assert SERVICE_LABELS == {spec.id: spec.llm_label for spec in SERVICE_CATALOG}
    assert SERVICE_CATEGORIES == {spec.id: spec.category for spec in SERVICE_CATALOG}


def test_every_catalog_entry_names_what_it_reads() -> None:
    for spec in SERVICE_CATALOG:
        assert spec.reads.strip(), spec.id
        assert len(spec.reads) <= 120, spec.id


def test_work_data_sources_read_the_texts_from_figma() -> None:
    reads = {spec.id: spec.reads for spec in SERVICE_CATALOG if spec.category == 'work_data'}
    assert reads == {
        'outlook': 'Betreff und Inhalt freigegebener Nachrichten',
        'calendar': 'Titel, Zeit und Beschreibung freigegebener Termine',
        'confluence': 'Seiten in freigegebenen Bereichen',
        'jira': 'Tickets aus deinen Projekten',
    }


def test_catalog_flags_match_registry() -> None:
    assert NAMESPACED_SERVICES == {spec.id for spec in SERVICE_CATALOG if spec.namespaced}
    assert SERVER_INSTRUCTIONS_SERVICES == {spec.id for spec in SERVICE_CATALOG if spec.server_instructions}
    assert READ_ONLY_SERVICES == {spec.id for spec in SERVICE_CATALOG if spec.read_only_service}
    assert READ_ONLY_ALLOWLIST == {
        spec.id: set(spec.read_only_allowlist) for spec in SERVICE_CATALOG if spec.read_only_allowlist
    }


def test_microsoft_learn_is_public_with_safe_defaults() -> None:
    spec = next(spec for spec in SERVICE_CATALOG if spec.id == 'microsoft_learn')
    assert (spec.name, spec.category, spec.url_setting, spec.auth) == (
        'Microsoft Learn',
        'public',
        'mcp_microsoft_learn',
        None,
    )
    assert not (spec.namespaced or spec.server_instructions or spec.read_only_service or spec.read_only_allowlist)


def test_microsoft_roadmap_is_public_and_allowlists_only_its_four_read_tools() -> None:
    spec = next(spec for spec in SERVICE_CATALOG if spec.id == 'microsoft_roadmap')
    assert (spec.name, spec.category, spec.url_setting, spec.auth) == (
        'Microsoft Roadmap & Azure Updates',
        'public',
        'mcp_microsoft_roadmap',
        None,
    )
    # The server marks no tool readOnly (probed 2026-12-11); all four only read release posts.
    assert spec.read_only_allowlist == {
        'get_recent_m365_roadmaps',
        'get_m365_roadmap_by_id',
        'get_recent_azure_updates',
        'get_azure_update_by_id',
    }
    assert not (spec.namespaced or spec.server_instructions or spec.read_only_service)
