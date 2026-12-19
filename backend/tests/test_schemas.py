"""Request schemas reject invalid input before it reaches an endpoint or the database."""

import uuid
from datetime import UTC, datetime

import pytest
from pydantic import BaseModel, ValidationError

from app.schemas import (
    AdminUserUpdate,
    BriefingOut,
    InvitationAcceptRequest,
    InvitationCreate,
    MeUpdate,
    MicrosoftConnectionOut,
    PasswordChangeRequest,
    PasswordResetConfirm,
    PasswordResetRequest,
    ServiceInfo,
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


@pytest.mark.parametrize('service_id', ['foo', 'Jira', 'http://evil', 'j'])
def test_me_update_unknown_or_malformed_service_id_raises(service_id: str) -> None:
    with pytest.raises(ValidationError):
        MeUpdate.model_validate({'enabledServices': [service_id]})


def test_me_update_known_service_ids_accepted() -> None:
    update = MeUpdate.model_validate({'enabledServices': ['jira', 'artificial_analysis']})
    assert update.enabled_services == ['jira', 'artificial_analysis']


@pytest.mark.parametrize('service_id', ['artificial_analysis', 'foo', 'http://evil'])
def test_admin_user_update_public_or_unknown_service_raises(service_id: str) -> None:
    with pytest.raises(ValidationError):
        AdminUserUpdate.model_validate({'grantedServices': [service_id]})


SERVICE_INFO = {'id': 'jira', 'label': 'Jira', 'reads': 'Tickets aus deinen Projekten', 'available': True}


def test_service_info_without_category_raises() -> None:
    with pytest.raises(ValidationError):
        ServiceInfo.model_validate({**SERVICE_INFO, 'granted': False})


def test_service_info_unknown_category_raises() -> None:
    with pytest.raises(ValidationError):
        ServiceInfo.model_validate({**SERVICE_INFO, 'granted': False, 'category': 'secret'})


@pytest.mark.parametrize('reads', ['', 'x' * 121])
def test_service_info_empty_or_long_reads_raises(reads: str) -> None:
    with pytest.raises(ValidationError):
        ServiceInfo.model_validate({**SERVICE_INFO, 'reads': reads, 'granted': False, 'category': 'work_data'})


def test_briefing_out_serializes_camel_case() -> None:
    card = BriefingOut(
        id=uuid.UUID(int=1),
        source='outlook',
        title='Angebot bis Freitag',
        occurred_at=None,
        summary='Kim fragt nach dem Angebot.',
        recommendation='Lass dir eine Antwort entwerfen.',
        method=None,
        recommended_model=None,
        created_at=datetime(2026, 12, 18, tzinfo=UTC),
    )
    body = card.model_dump(by_alias=True)
    assert {'occurredAt', 'recommendedModel', 'createdAt'} <= body.keys()


def test_briefing_out_unknown_source_raises() -> None:
    with pytest.raises(ValidationError):
        BriefingOut.model_validate(
            {
                'id': str(uuid.UUID(int=1)),
                'source': 'jira',
                'title': 'x',
                'summary': 'x',
                'recommendation': 'x',
                'createdAt': '2026-12-18T00:00:00Z',
            }
        )


def test_microsoft_connection_unknown_state_raises() -> None:
    with pytest.raises(ValidationError):
        MicrosoftConnectionOut.model_validate({'state': 'pending'})
