"""AdminUserUpdate rejects explicit nulls and removes duplicate grants before AGALL-101 writes them to the DB."""

import pytest
from pydantic import ValidationError

from app.schemas import AdminUserUpdate


@pytest.mark.parametrize('body', [{'isAdmin': None}, {'grantedServices': None}])
def test_admin_user_update_explicit_null_raises(body: dict) -> None:
    with pytest.raises(ValidationError):
        AdminUserUpdate.model_validate(body)


def test_admin_user_update_null_in_unknown_key_is_ignored() -> None:
    update = AdminUserUpdate.model_validate({'grantedServices': ['jira'], 'note': None})
    assert update.granted_services == ['jira']


def test_admin_user_update_duplicate_grants_are_removed_and_sorted() -> None:
    update = AdminUserUpdate.model_validate({'grantedServices': ['jira', 'confluence', 'jira']})
    assert update.granted_services == ['confluence', 'jira']


def test_admin_user_update_missing_fields_stay_unset() -> None:
    update = AdminUserUpdate.model_validate({})
    assert update.model_fields_set == set()


def test_admin_user_update_openapi_schema_has_no_null() -> None:
    properties = AdminUserUpdate.model_json_schema(by_alias=True)['properties']
    assert properties['isAdmin']['type'] == 'boolean' and 'anyOf' not in properties['isAdmin']
    assert properties['grantedServices']['type'] == 'array' and 'anyOf' not in properties['grantedServices']
