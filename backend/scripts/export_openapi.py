"""Write backend/openapi.json from create_app, so the frontend mock API and CI can check the API contract.

Needs no database and no agent (the app's lifespan does not run). Run from `backend/` after changing
`app/schemas.py` or a route, and commit the file in the same PR:

    uv run python -m scripts.export_openapi
"""

import json
import sys
from pathlib import Path

from fastapi import FastAPI

from app.main import create_app
from app.settings import get_settings

OPENAPI_PATH = Path(__file__).resolve().parent.parent / 'openapi.json'


class OpenApiExporter:
    """Render the OpenAPI document of an app as stable, sorted JSON."""

    def __init__(self, app: FastAPI) -> None:
        """Keep the app whose OpenAPI document is rendered."""
        self._app = app

    def render(self) -> str:
        """Return the OpenAPI document as sorted, indented JSON with a trailing newline."""
        return json.dumps(self._app.openapi(), indent=2, sort_keys=True, ensure_ascii=False) + '\n'

    def write(self, path: Path) -> None:
        """Write the rendered document to `path`."""
        path.write_text(self.render(), encoding='utf-8')


def main() -> int:
    """Write openapi.json next to this script's folder; return the process exit code."""
    OpenApiExporter(create_app(get_settings())).write(OPENAPI_PATH)
    print(f'Wrote {OPENAPI_PATH.name}.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
