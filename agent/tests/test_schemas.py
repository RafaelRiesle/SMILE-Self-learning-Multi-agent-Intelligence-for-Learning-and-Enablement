"""Tests for the agent contract in agent_service/schemas.py."""

import pytest
from pydantic import ValidationError

from agent_service.schemas import RunRequest, ServiceInfo

from .conftest import run_body


@pytest.mark.parametrize('service_id', ['foo', 'Jira', 'http://evil', 'j'])
def test_run_request_unknown_or_malformed_service_id_rejected(service_id: str) -> None:
    with pytest.raises(ValidationError):
        RunRequest.model_validate(run_body(enabled_services=[service_id]))


def test_run_request_known_service_ids_accepted() -> None:
    request = RunRequest.model_validate(run_body(enabled_services=['jira', 'artificial_analysis']))
    assert request.enabled_services == ['jira', 'artificial_analysis']


def test_service_info_without_category_rejected() -> None:
    with pytest.raises(ValidationError):
        ServiceInfo.model_validate({'id': 'jira', 'label': 'Jira', 'available': True})


def test_service_info_unknown_category_rejected() -> None:
    with pytest.raises(ValidationError):
        ServiceInfo.model_validate({'id': 'jira', 'label': 'Jira', 'available': True, 'category': 'secret'})
