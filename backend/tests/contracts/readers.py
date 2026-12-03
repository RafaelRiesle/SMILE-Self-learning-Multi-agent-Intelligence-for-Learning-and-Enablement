"""Readers and checkers for the contract tests: read other services' files without importing their packages."""

import ast
import importlib.util
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from types import ModuleType
from typing import Any, get_args

from pydantic import BaseModel, ValidationError

REPO_ROOT = Path(__file__).resolve().parents[3]


def display_path(path: Path) -> str:
    """Return `path` relative to the repo root for messages, or as given if it lies outside."""
    try:
        return str(path.resolve().relative_to(REPO_ROOT))
    except ValueError:
        return str(path)


@dataclass(frozen=True)
class SourceValue:
    """One value found in a source file, with its location for error messages."""

    value: str
    file: str
    line: int

    @property
    def where(self) -> str:
        """Return `file:line`."""
        return f'{self.file}:{self.line}'


@dataclass(frozen=True)
class SourceIds:
    """All IDs of one definition (alias, list or dict) and where the definition starts."""

    label: str
    file: str
    line: int
    values: list[SourceValue]

    @property
    def where(self) -> str:
        """Return `file:line` of the definition."""
        return f'{self.file}:{self.line}'


class PythonSource:
    """Base class for readers that parse one Python file with ast."""

    def __init__(self, path: Path) -> None:
        """Parse the file once."""
        self.file = display_path(path)
        self._tree = ast.parse(path.read_text(encoding='utf-8'), filename=str(path))

    def _assigned_value(self, name: str) -> ast.expr:
        """Return the value of the module-level assignment `name = …` or `name: T = …`."""
        for node in self._tree.body:
            if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in node.targets):
                return node.value
            if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == name:
                if node.value is not None:
                    return node.value
        raise LookupError(f'{name} is not assigned at module level in {self.file}')

    def _string(self, node: ast.expr | None) -> SourceValue | None:
        """Return a string constant as SourceValue, or None for anything else."""
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            return SourceValue(node.value, self.file, node.lineno)
        return None


class LiteralAliasReader(PythonSource):
    """Read the values of a `Name = Literal[...]` alias."""

    def aliases(self) -> list[str]:
        """Return the names of all module-level `Name = Literal[...]` aliases, in source order."""
        return [
            target.id
            for node in self._tree.body
            if isinstance(node, ast.Assign)
            and isinstance(node.value, ast.Subscript)
            and isinstance(node.value.value, ast.Name)
            and node.value.value.id == 'Literal'
            for target in node.targets
            if isinstance(target, ast.Name)
        ]

    def read(self, alias: str) -> SourceIds:
        """Return the alias values; raise LookupError if the alias is missing or not a Literal."""
        value = self._assigned_value(alias)
        if not (isinstance(value, ast.Subscript) and isinstance(value.value, ast.Name) and value.value.id == 'Literal'):
            raise LookupError(f'{alias} in {self.file} is not a Literal[...] alias')
        items = value.slice.elts if isinstance(value.slice, ast.Tuple) else [value.slice]
        values = [v for v in (self._string(item) for item in items) if v is not None]
        return SourceIds(alias, self.file, value.lineno, values)


class DictKeyReader(PythonSource):
    """Read the string keys of a module-level dict literal."""

    def read(self, name: str) -> SourceIds:
        """Return the dict keys; raise LookupError if `name` is missing or not a dict literal."""
        value = self._assigned_value(name)
        if not isinstance(value, ast.Dict):
            raise LookupError(f'{name} in {self.file} is not a dict literal')
        values = [v for v in (self._string(key) for key in value.keys) if v is not None]
        return SourceIds(name, self.file, value.lineno, values)

    def read_local(self, name: str) -> SourceIds:
        """Return the keys of the first dict literal assigned to `name` anywhere in the file, e.g. in a function."""
        for node in ast.walk(self._tree):
            if (
                isinstance(node, ast.Assign)
                and any(isinstance(t, ast.Name) and t.id == name for t in node.targets)
                and isinstance(node.value, ast.Dict)
            ):
                values = [v for v in (self._string(key) for key in node.value.keys) if v is not None]
                return SourceIds(name, self.file, node.lineno, values)
        raise LookupError(f'no dict literal is assigned to {name} in {self.file}')


class ResultKeyReader(PythonSource):
    """Read the string keys a file reads from a variable via `var['key']` or `var.get('key')`."""

    def read(self, variable: str) -> list[SourceValue]:
        """Return every key read from `variable`, in source order."""
        found: list[tuple[int, int, SourceValue]] = []
        for node in ast.walk(self._tree):
            key: ast.expr | None = None
            if isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name) and node.value.id == variable:
                key = node.slice
            elif (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Attribute)
                and node.func.attr == 'get'
                and isinstance(node.func.value, ast.Name)
                and node.func.value.id == variable
                and node.args
            ):
                key = node.args[0]
            value = self._string(key)
            if key is not None and value is not None:
                found.append((key.lineno, key.col_offset, value))
        return [value for _, _, value in sorted(found, key=lambda item: (item[0], item[1]))]


class FrontendIdReader:
    """Read IDs from an `export const NAME = [...]` or `{...}` block of a JavaScript file via regex."""

    _ID = re.compile(r"\bid:\s*'([^']+)'")
    _KEY = re.compile(r'^\s+([A-Za-z_$][\w$]*)\s*:', re.MULTILINE)

    def __init__(self, path: Path) -> None:
        """Read the file once."""
        self.file = display_path(path)
        self._text = path.read_text(encoding='utf-8')

    def _block(self, name: str) -> tuple[int, str]:
        """Return the start offset and text of the block; it ends at the first `];` or `};` at column 0."""
        match = re.search(rf'^export const {re.escape(name)} = [\[{{]\n(.*?)^[\]}}];', self._text, re.M | re.S)
        if match is None:
            raise LookupError(f'export const {name} = [ … ]; or {{ … }}; not found in {self.file}')
        return match.start(), match.group(0)

    def _line(self, offset: int) -> int:
        """Return the 1-based line number of a character offset."""
        return self._text.count('\n', 0, offset) + 1

    def _collect(self, name: str, pattern: re.Pattern[str]) -> SourceIds:
        """Return every first group of `pattern` inside the block, with its line."""
        start, block = self._block(name)
        values = [SourceValue(m.group(1), self.file, self._line(start + m.start(1))) for m in pattern.finditer(block)]
        return SourceIds(name, self.file, self._line(start), values)

    def read_ids(self, name: str) -> SourceIds:
        """Return all `id: '…'` values in the block (a list of options, or an object of objects with ids)."""
        return self._collect(name, self._ID)

    def read_keys(self, name: str) -> SourceIds:
        """Return the keys of a flat object block such as `{ texts: 'E-Mails & Texte', … }`."""
        return self._collect(name, self._KEY)


class IdComparer:
    """Compare a set of IDs against the reference set (the backend alias)."""

    def mismatches(self, reference: SourceIds, other: SourceIds) -> list[str]:
        """Return one message per missing or extra ID, each with file and line."""
        problems = [
            f'{ids.label} ({ids.where}) has no IDs; the reader pattern may no longer fit the file'
            for ids in (reference, other)
            if not ids.values
        ]
        ref_values = {v.value for v in reference.values}
        other_values = {v.value for v in other.values}
        problems += [
            f"'{v.value}' ({reference.label}, {v.where}) is missing in {other.label} ({other.where})"
            for v in reference.values
            if v.value not in other_values
        ]
        problems += [
            f"'{v.value}' ({other.label}, {v.where}) is not in {reference.label} ({reference.where})"
            for v in other.values
            if v.value not in ref_values
        ]
        return problems


class ShapeChecker:
    """Check JSON data against a Pydantic model, including keys the model would silently ignore."""

    def problems(self, model: type[BaseModel], data: Any) -> list[str]:  # Any: JSON from a test double
        """Return validation errors and unknown keys (also in nested models); empty if the data matches."""
        name = model.__name__
        problems: list[str] = []
        try:
            model.model_validate(data)
        except ValidationError as exc:
            problems += [f'{name}.{".".join(map(str, e["loc"]))}: {e["msg"]}' for e in exc.errors()]
        return problems + self._unknown_keys(model, data, name)

    def _unknown_keys(self, model: type[BaseModel], data: Any, path: str) -> list[str]:  # Any: JSON
        """Return keys in `data` that are not fields of `model`, recursing into nested models."""
        if not isinstance(data, dict):
            return []
        fields = model.model_fields
        allowed = set(fields) | {f.alias for f in fields.values() if f.alias}
        problems = [f"{path}: unknown key '{key}'" for key in data if key not in allowed]
        for field_name, field in fields.items():
            key = field.alias or field_name
            nested = self._nested_model(field.annotation)
            value = data.get(key)
            if nested is None:
                continue
            if isinstance(value, dict):
                problems += self._unknown_keys(nested, value, f'{path}.{key}')
            elif isinstance(value, list):
                for i, item in enumerate(value):
                    problems += self._unknown_keys(nested, item, f'{path}.{key}[{i}]')
        return problems

    def _nested_model(self, annotation: Any) -> type[BaseModel] | None:  # Any: a typing annotation
        """Return the BaseModel inside an annotation such as `Item`, `list[Item]` or `Item | None`."""
        if isinstance(annotation, type) and issubclass(annotation, BaseModel):
            return annotation
        for arg in get_args(annotation):
            found = self._nested_model(arg)
            if found is not None:
                return found
        return None


class ModuleLoader:
    """Import another service's Python file by path, so its package and dependencies are never imported."""

    def load(self, path: Path) -> ModuleType:
        """Execute the file as a module under a private name and return it."""
        name = f'contract_{path.parent.name}_{path.stem}'
        spec = importlib.util.spec_from_file_location(name, path)
        if spec is None or spec.loader is None:
            raise ImportError(f'cannot load {display_path(path)}')
        module = importlib.util.module_from_spec(spec)
        sys.modules[name] = module  # pydantic resolves annotations through sys.modules
        spec.loader.exec_module(module)
        return module

    def model(self, module: ModuleType, name: str) -> type[BaseModel]:
        """Return the Pydantic model `name` from a loaded module."""
        obj = vars(module).get(name)
        if not (isinstance(obj, type) and issubclass(obj, BaseModel)):
            raise LookupError(f'{name} is not a Pydantic model in {module.__file__}')
        return obj
