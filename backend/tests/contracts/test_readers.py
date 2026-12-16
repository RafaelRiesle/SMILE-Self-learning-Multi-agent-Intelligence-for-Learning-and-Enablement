"""Unit tests for the source readers and checkers the contract tests use (synthetic files, no other service)."""

from pathlib import Path

import pytest
from pydantic import BaseModel

from tests.contracts.readers import (
    CatalogReader,
    DictKeyReader,
    FrontendIdReader,
    FrozensetReader,
    IdComparer,
    LiteralAliasReader,
    ResultKeyReader,
    ShapeChecker,
    SourceIds,
    SourceValue,
)

PYTHON = """\
from typing import Literal

Color = Literal['red', 'green']
LABELS: dict[str, str] = {
    'red': 'Rot',
    'green': 'Grün',
}


def use(result):
    return result['text'], result.get('why'), other['nope']
"""

JAVASCRIPT = """\
export const COLORS = [
  { id: 'red', label: 'Rot' },
  { id: 'green', label: 'Grün' },
];

export const COLOR_LABELS = {
  red: 'Rot',
  blue: 'Blau',
};
"""


@pytest.fixture
def python_file(tmp_path: Path) -> Path:
    path = tmp_path / 'colors.py'
    path.write_text(PYTHON, encoding='utf-8')
    return path


@pytest.fixture
def js_file(tmp_path: Path) -> Path:
    path = tmp_path / 'colors.js'
    path.write_text(JAVASCRIPT, encoding='utf-8')
    return path


def test_literal_alias_reader_values_with_lines(python_file: Path) -> None:
    ids = LiteralAliasReader(python_file).read('Color')
    assert ids.line == 3
    assert [(v.value, v.line) for v in ids.values] == [('red', 3), ('green', 3)]


def test_literal_alias_reader_missing_alias_raises(python_file: Path) -> None:
    with pytest.raises(LookupError, match='Shape'):
        LiteralAliasReader(python_file).read('Shape')


def test_dict_key_reader_annotated_dict_keys(python_file: Path) -> None:
    ids = DictKeyReader(python_file).read('LABELS')
    assert [(v.value, v.line) for v in ids.values] == [('red', 5), ('green', 6)]


def test_result_key_reader_subscript_and_get_only_for_variable(python_file: Path) -> None:
    keys = ResultKeyReader(python_file).read('result')
    assert [(v.value, v.line) for v in keys] == [('text', 11), ('why', 11)]


def test_frontend_id_reader_ids_and_keys(js_file: Path) -> None:
    reader = FrontendIdReader(js_file)
    ids = reader.read_ids('COLORS')
    assert ids.line == 1
    assert [(v.value, v.line) for v in ids.values] == [('red', 2), ('green', 3)]
    assert [(v.value, v.line) for v in reader.read_keys('COLOR_LABELS').values] == [('red', 7), ('blue', 8)]


def test_frontend_id_reader_missing_block_raises(js_file: Path) -> None:
    with pytest.raises(LookupError, match='SHAPES'):
        FrontendIdReader(js_file).read_ids('SHAPES')


def _ids(label: str, file: str, line: int, values: list[str]) -> SourceIds:
    return SourceIds(label, file, line, [SourceValue(v, file, line + i) for i, v in enumerate(values)])


def test_id_comparer_missing_and_extra_values_with_file_and_line() -> None:
    reference = _ids('backend Color', 'backend/app/schemas.py', 10, ['red', 'green'])
    other = _ids('frontend COLORS', 'frontend/src/colors.js', 3, ['red', 'blue'])
    assert IdComparer().mismatches(reference, other) == [
        "'green' (backend Color, backend/app/schemas.py:11) is missing in frontend COLORS (frontend/src/colors.js:3)",
        "'blue' (frontend COLORS, frontend/src/colors.js:4) is not in backend Color (backend/app/schemas.py:10)",
    ]


def test_id_comparer_empty_source_reported() -> None:
    reference = _ids('backend Color', 'b.py', 1, ['red'])
    assert IdComparer().mismatches(reference, _ids('frontend COLORS', 'c.js', 1, [])) == [
        'frontend COLORS (c.js:1) has no IDs; the reader pattern may no longer fit the file',
        "'red' (backend Color, b.py:1) is missing in frontend COLORS (c.js:1)",
    ]


class Inner(BaseModel):
    name: str


class Outer(BaseModel):
    text: str
    items: list[Inner] = []
    inner: Inner | None = None


def test_shape_checker_valid_data_no_problems() -> None:
    assert ShapeChecker().problems(Outer, {'text': 'a', 'items': [{'name': 'x'}], 'inner': None}) == []


def test_shape_checker_missing_and_extra_keys_reported() -> None:
    problems = ShapeChecker().problems(Outer, {'txt': 'a', 'items': [{'name': 'x', 'extra': 1}]})
    assert "Outer: unknown key 'txt'" in problems
    assert "Outer.items[0]: unknown key 'extra'" in problems
    assert any('text' in p and 'Field required' in p for p in problems)


def test_literal_alias_reader_aliases_lists_module_level_literals(python_file: Path) -> None:
    assert LiteralAliasReader(python_file).aliases() == ['Color']


def test_literal_alias_reader_annotated_and_type_statement_aliases_found(tmp_path: Path) -> None:
    path = tmp_path / 'aliases.py'
    path.write_text(
        'from typing import Literal, TypeAlias\n\n'
        "Plain = Literal['a']\n"
        "Annotated: TypeAlias = Literal['b']\n"
        "type Statement = Literal['c', 'd']\n",
        encoding='utf-8',
    )
    reader = LiteralAliasReader(path)
    assert reader.aliases() == ['Plain', 'Annotated', 'Statement']
    assert [v.value for v in reader.read('Annotated').values] == ['b']
    assert [v.value for v in reader.read('Statement').values] == ['c', 'd']


def test_literal_alias_reader_non_string_element_raises(tmp_path: Path) -> None:
    path = tmp_path / 'nested.py'
    path.write_text("from typing import Literal\n\nColor = Literal['red', Other]\n", encoding='utf-8')
    with pytest.raises(LookupError, match='only string'):
        LiteralAliasReader(path).read('Color')


def test_id_comparer_duplicate_values_reported() -> None:
    reference = _ids('backend Color', 'b.py', 1, ['red'])
    other = _ids('frontend COLORS', 'c.js', 5, ['red', 'red'])
    assert IdComparer().mismatches(reference, other) == ["'red' is listed twice in frontend COLORS (c.js:6)"]


class Holder(BaseModel):
    by_key: dict[str, Inner] = {}


def test_shape_checker_dict_of_models_checks_values_not_keys() -> None:
    assert ShapeChecker().problems(Holder, {'by_key': {'texts': {'name': 'x'}}}) == []
    assert ShapeChecker().problems(Holder, {'by_key': {'texts': {'name': 'x', 'extra': 1}}}) == [
        "Holder.by_key['texts']: unknown key 'extra'"
    ]


SETS = """\
COLORS: frozenset[str] = frozenset({'red', 'green'})
NOT_A_SET = ['red']
"""


@pytest.fixture
def sets_file(tmp_path: Path) -> Path:
    path = tmp_path / 'sets.py'
    path.write_text(SETS, encoding='utf-8')
    return path


def test_frozenset_reader_values_with_lines(sets_file: Path) -> None:
    ids = FrozensetReader(sets_file).read('COLORS')
    assert sorted(v.value for v in ids.values) == ['green', 'red']
    assert ids.line == 1


def test_frozenset_reader_not_a_frozenset_raises(sets_file: Path) -> None:
    with pytest.raises(LookupError, match='frozenset'):
        FrozensetReader(sets_file).read('NOT_A_SET')


def test_frontend_id_reader_strings_of_one_line_array(tmp_path: Path) -> None:
    path = tmp_path / 'ids.js'
    path.write_text("export const WARM = ['red', 'orange'];\n", encoding='utf-8')
    ids = FrontendIdReader(path).read_strings('WARM')
    assert [(v.value, v.line) for v in ids.values] == [('red', 1), ('orange', 1)]


CATALOG = """\
SPECS: tuple[Spec, ...] = (
    Spec(
        id='red',
        category='warm',
    ),
    Spec(id='blue', category='cold'),
)
BROKEN = (Spec(name='no id'),)
"""


@pytest.fixture
def catalog_file(tmp_path: Path) -> Path:
    path = tmp_path / 'catalog.py'
    path.write_text(CATALOG, encoding='utf-8')
    return path


def test_catalog_reader_ids_with_lines(catalog_file: Path) -> None:
    ids = CatalogReader(catalog_file).read('SPECS')
    assert [(v.value, v.line) for v in ids.values] == [('red', 3), ('blue', 6)]
    assert ids.line == 1


def test_catalog_reader_read_with_returns_only_matching_entries(catalog_file: Path) -> None:
    ids = CatalogReader(catalog_file).read_with('SPECS', 'category', 'warm')
    assert [v.value for v in ids.values] == ['red']


def test_catalog_reader_entry_without_id_raises(catalog_file: Path) -> None:
    with pytest.raises(LookupError, match="id='…'"):
        CatalogReader(catalog_file).read('BROKEN')
