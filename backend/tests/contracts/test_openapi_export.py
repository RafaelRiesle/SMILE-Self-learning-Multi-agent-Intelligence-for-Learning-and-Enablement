"""Contract test: the committed backend/openapi.json is exactly what the app generates today."""

import difflib

import pytest

from app.main import create_app
from app.settings import Settings
from scripts.export_openapi import OPENAPI_PATH, OpenApiExporter

HINT = 'backend/openapi.json is stale. Run in backend/: uv run python -m scripts.export_openapi, then commit it.'


def test_committed_openapi_json_matches_app_equal(settings: Settings) -> None:
    expected = OpenApiExporter(create_app(settings=settings)).render()
    if not OPENAPI_PATH.exists():
        pytest.fail(f'{HINT} (file missing)')
    actual = OPENAPI_PATH.read_text(encoding='utf-8')
    if actual != expected:
        diff = difflib.unified_diff(
            actual.splitlines(), expected.splitlines(), 'committed', 'generated', n=1, lineterm=''
        )
        pytest.fail(HINT + '\n' + '\n'.join(list(diff)[:40]))
