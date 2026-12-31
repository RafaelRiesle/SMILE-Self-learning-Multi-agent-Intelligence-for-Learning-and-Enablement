"""Tests for the fixed instruction texts in agent_service/instructions.py."""

from typing import get_args

from agent_service.instructions import (
    AI_EXPERIENCE_INSTRUCTIONS,
    BRIEFING_INSTRUCTIONS,
    FEATURES_INSTRUCTIONS,
    INSIGHTS_INSTRUCTIONS,
    KEEP_GIVEN_LENGTH,
    build_profile_instructions,
)
from agent_service.schemas import AiExperience, UserProfile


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


def profile_text(**fields: str) -> str:
    """Build the profile instructions for Alex with the given profile IDs."""
    return build_profile_instructions(UserProfile.model_validate({'name': 'Alex', **fields}))


def test_ai_experience_instructions_cover_every_level() -> None:
    assert set(AI_EXPERIENCE_INSTRUCTIONS) == set(get_args(AiExperience))


def test_profile_instructions_beginner_explains_terms_and_gives_prompt() -> None:
    text = profile_text(ai_experience='beginner')
    assert AI_EXPERIENCE_INSTRUCTIONS['beginner'] in text
    for phrase in ('Fachbegriffe', 'kleinen Schritten', 'Beispiel-Prompt zum Kopieren'):
        assert phrase in text


def test_profile_instructions_intermediate_names_method_and_reason() -> None:
    text = profile_text(ai_experience='intermediate')
    for phrase in ('Grundlagen voraus', 'Methode mit ihrem Namen', 'begründe'):
        assert phrase in text


def test_profile_instructions_advanced_skips_basics_names_limits() -> None:
    text = profile_text(ai_experience='advanced')
    for phrase in ('keine Grundlagen', 'fortgeschrittene Techniken', 'Grenzen'):
        assert phrase in text


def test_profile_instructions_without_ai_experience_unchanged() -> None:
    assert profile_text(position='marketing', answer_style='concise') == (
        'Sprich die Nutzer:in mit ihrem Vornamen an: Alex.\n'
        'Die Nutzer:in arbeitet in Marketing & Kommunikation. Wähle Beispiele aus Texten, '
        'Kampagnen, Tonalität, Social Media und Pressearbeit.\n'
        'Antworte kurz und prägnant: höchstens drei Sätze, keine Einleitung.'
    )
    assert KEEP_GIVEN_LENGTH not in profile_text(answer_style='concise')


def test_profile_instructions_experience_before_answer_style_with_length_rule() -> None:
    lines = profile_text(position='leadership', ai_experience='beginner', answer_style='concise').split('\n')
    assert lines[2:] == [
        AI_EXPERIENCE_INSTRUCTIONS['beginner'],
        KEEP_GIVEN_LENGTH,
        'Antworte kurz und prägnant: höchstens drei Sätze, keine Einleitung.',
    ]


def test_profile_instructions_experience_without_answer_style_keeps_given_length() -> None:
    # The briefing agent asks for one or two sentences; the beginner text must not stretch that (review AGALL-169).
    lines = profile_text(ai_experience='beginner').split('\n')
    assert lines[1:] == [AI_EXPERIENCE_INSTRUCTIONS['beginner'], KEEP_GIVEN_LENGTH]
    assert KEEP_GIVEN_LENGTH == 'Halte dabei die vorgegebene Länge ein.'
