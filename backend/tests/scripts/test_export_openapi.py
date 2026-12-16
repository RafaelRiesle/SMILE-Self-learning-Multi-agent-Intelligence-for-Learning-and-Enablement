"""Unit tests for the OpenAPI export that keeps backend/openapi.json in sync with the app (no DB needed)."""

import json
from pathlib import Path

from fastapi import FastAPI
from pydantic import BaseModel

from scripts.export_openapi import OpenApiExporter


class Item(BaseModel):
    zeta: int
    alpha: str


def _demo_app() -> FastAPI:
    app = FastAPI(title='Demo')

    @app.get('/b', response_model=Item)
    async def b() -> Item:
        return Item(zeta=1, alpha='a')

    @app.get('/a')
    async def a() -> dict:
        return {}

    return app


def test_render_sorted_keys_and_trailing_newline_stable() -> None:
    text = OpenApiExporter(_demo_app()).render()
    assert text.endswith('}\n')
    doc = json.loads(text)
    assert list(doc['paths']) == ['/a', '/b']
    assert list(doc['components']['schemas']['Item']['properties']) == ['alpha', 'zeta']
    assert OpenApiExporter(_demo_app()).render() == text


def test_write_creates_file_with_rendered_text(tmp_path: Path) -> None:
    exporter = OpenApiExporter(_demo_app())
    target = tmp_path / 'openapi.json'
    exporter.write(target)
    assert target.read_text(encoding='utf-8') == exporter.render()
