# Contributing Guide

This guide covers naming and file conventions. The binding rules for workflow, checks, Python style and security are
in `AGENTS.md` (repo root) and the `AGENTS.md` of each service; if anything here disagrees with them, `AGENTS.md` wins.

---

## Python Conventions

| Category       | Convention                                     | Example                 |
| -------------- | ---------------------------------------------- | ----------------------- |
| File Names     | lowercase with underscores                     | `data_loader.py`        |
| Variable Names | `snake_case`                                   | `total_count`           |
| Function Names | `snake_case`                                   | `load_data()`           |
| Class Names    | `PascalCase`                                   | `DataLoader`            |
| Constants      | `UPPER_CASE`                                   | `MAX_RETRIES`           |
| Formatting     | ruff, configured in `pyproject.toml`           | `uv run ruff format .`  |
| Imports        | standard → third-party → local (ruff rule `I`) | –                       |
| Type Hints     | required on every parameter and return value   | `def load() -> list[str]:` |
| Docstrings     | one-line, imperative, ends with a period       | `"""Load all tickets."""` |
| Error Handling | specific exceptions only                       | `except ValueError:`    |

Notes:

- Formatting, import order and linting are enforced by **ruff**. Line length, quote style and the selected lint rules
  are set in `[tool.ruff]` of `agent/pyproject.toml` and `backend/pyproject.toml`; they are not repeated here.
- Types are checked with **ty** (`uv run ty check`).
- Run the checks of a service with `make check-agent` or `make check-backend` (see `AGENTS.md`, "Commands").

---

## Project Structure

Each Python service is its own uv project with a flat package layout:

```
agent/                   backend/
├── agent_service/       ├── app/
├── tests/               ├── alembic/
├── pyproject.toml       ├── tests/
└── uv.lock              ├── pyproject.toml
                         └── uv.lock
```

New test files mirror the source path, e.g. `agent_service/agents/smile.py` → `tests/agents/test_smile.py`.

---

## JSON Conventions

JSON files used for configuration or data exchange should follow these rules:

| Rule         | Convention                      |
| ------------ | ------------------------------- |
| Key Naming   | `lowerCamelCase`                |
| Root Element | Prefer an object                |
| Structure    | Predictable, avoid deep nesting |
| Indentation  | 2 spaces                        |
| Comments     | Not allowed (standard JSON)     |

### Example JSON

```json
{
  "userId": 123,
  "name": "Alice",
  "roles": ["admin", "editor"],
  "settings": {
    "theme": "dark"
  }
}
```

---

## Dependency & Environment Management

| Topic                | Convention                                                       |
| -------------------- | ---------------------------------------------------------------- |
| Tool                 | uv (Python), npm (frontend)                                      |
| Virtual Environments | Managed by uv                                                    |
| Adding Dependencies  | `uv add [--dev]` / `npm install [-D]`; ask the team first        |
| Lock Files           | `uv.lock` and `package-lock.json` are committed, never hand-edited |
| Python Version       | Defined in `pyproject.toml`                                      |

---

## Commit Message Convention

This project follows **Conventional Commits**.

Format:

```
type: short description
```

| Type     | Usage                    |
| -------- | ------------------------ |
| feat     | New feature              |
| fix      | Bug fix                  |
| chore    | Tooling / setup changes  |
| docs     | Documentation            |
| refactor | Code restructuring       |
| test     | Adding or updating tests |

Example:

```
docs: align READMEs and CONTRIBUTING with AGENTS.md
```

---

## Summary

- Follow the rules in `AGENTS.md`; this file only adds naming and file conventions
- Use uv for Python dependencies and environments, npm for the frontend
- Keep code formatted, typed and lint-free (`make check`)
