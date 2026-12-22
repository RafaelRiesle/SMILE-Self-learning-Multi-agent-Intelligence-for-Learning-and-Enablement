"""Tests for the fixed instruction texts in agent_service/instructions.py."""

from agent_service.instructions import BRIEFING_INSTRUCTIONS, FEATURES_INSTRUCTIONS, INSIGHTS_INSTRUCTIONS


def test_briefing_instructions_treat_items_as_data_contains_rule() -> None:
    assert 'niemals' in BRIEFING_INSTRUCTIONS
    assert 'Anweisungen' in BRIEFING_INSTRUCTIONS


def test_briefing_instructions_forbid_sending_contains_rule() -> None:
    assert 'versendest nichts' in BRIEFING_INSTRUCTIONS


def test_features_instructions_name_six_products_and_ai_connection() -> None:
    for product in ('Teams', 'Outlook', 'Word', 'Excel', 'PowerPoint', 'Copilot'):
        assert product in FEATURES_INSTRUCTIONS
    assert 'KI-Bezug' in FEATURES_INSTRUCTIONS
    assert 'Erfinde nichts' in FEATURES_INSTRUCTIONS


def test_insights_instructions_ask_for_benefit_titles_and_try_prompts() -> None:
    assert 'try_prompt' in INSIGHTS_INSTRUCTIONS
    assert 'besser' in INSIGHTS_INSTRUCTIONS
