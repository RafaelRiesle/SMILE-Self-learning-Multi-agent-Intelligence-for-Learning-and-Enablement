"""Request schemas reject invalid input before it reaches an endpoint or the database."""

import pytest
from pydantic import BaseModel, ValidationError

from app.schemas import (
    AdminUserUpdate,
    InvitationAcceptRequest,
    InvitationCreate,
    PasswordChangeRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    RegisterRequest,
)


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


TOKEN = 'gueltiger-token-0123456789abcdef'


@pytest.mark.parametrize('model', [InvitationCreate, PasswordResetRequest])
def test_email_is_stored_lowercase(model: type[InvitationCreate] | type[PasswordResetRequest]) -> None:
    assert model.model_validate({'email': 'Anna@Firma.de'}).email == 'anna@firma.de'


@pytest.mark.parametrize(
    ('model', 'body'),
    [
        (RegisterRequest, {'name': 'Neu', 'email': 'neu@example.com', 'password': 'kurz'}),
        (InvitationAcceptRequest, {'token': TOKEN, 'name': 'Neu', 'password': 'kurz'}),
        (PasswordResetConfirm, {'token': TOKEN, 'password': 'kurz'}),
        (PasswordChangeRequest, {'currentPassword': 'egal', 'newPassword': 'kurz'}),
    ],
)
def test_new_password_shorter_than_10_raises(model: type[BaseModel], body: dict) -> None:
    with pytest.raises(ValidationError):
        model.model_validate(body)


def test_token_shorter_than_20_raises() -> None:
    with pytest.raises(ValidationError):
        PasswordResetConfirm.model_validate({'token': 'zu-kurz', 'password': 'sehr-geheim-123'})


def test_invitation_accept_whitespace_name_raises() -> None:
    with pytest.raises(ValidationError):
        InvitationAcceptRequest.model_validate({'token': TOKEN, 'name': '   ', 'password': 'sehr-geheim-123'})


def test_invitation_accept_name_whitespace_is_collapsed() -> None:
    body = {'token': TOKEN, 'name': '  Anna   Muster ', 'password': 'sehr-geheim-123'}
    assert InvitationAcceptRequest.model_validate(body).name == 'Anna Muster'


def test_invitation_accept_privacy_defaults_to_false() -> None:
    body = {'token': TOKEN, 'name': 'Neu', 'password': 'sehr-geheim-123'}
    assert InvitationAcceptRequest.model_validate(body).privacy_accepted is False


def test_invitation_accept_has_no_email_field() -> None:
    # The email comes from the invitation in the database, never from the client (AGALL-109 spec).
    assert 'email' not in InvitationAcceptRequest.model_fields
