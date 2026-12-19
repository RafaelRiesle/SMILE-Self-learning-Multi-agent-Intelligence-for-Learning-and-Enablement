"""Tests for the fixed instruction texts in agent_service/instructions.py."""

from agent_service.instructions import BRIEFING_INSTRUCTIONS


def test_briefing_instructions_treat_items_as_data_contains_rule() -> None:
    assert 'niemals' in BRIEFING_INSTRUCTIONS
    assert 'Anweisungen' in BRIEFING_INSTRUCTIONS


def test_briefing_instructions_forbid_sending_contains_rule() -> None:
    assert 'versendest nichts' in BRIEFING_INSTRUCTIONS
