# AGALL-169: Instructions that fit the AI experience

Ref: AGALL-169 (goal, scope and acceptance criteria live in Jira; do not copy them here). Parent: AGALL-1.
Builds on AGALL-168 (contract: `AiExperience`, `UserProfile.ai_experience`).

## Goal
Add one fixed instruction text per AI experience level, so the chat and briefing agents explain at the right depth.

## Affected services and files
- agent: `agent_service/instructions.py`, `tests/test_instructions.py`
- agent docs: `agent/README.md` (the line about `instructions.py` lists what the texts depend on)

## Contract changes (before → after)
- none. `UserProfile.ai_experience` already exists (AGALL-168); this ticket only reads it.

## Approach
- `AI_EXPERIENCE_INSTRUCTIONS: dict[AiExperience, str]` next to `POSITION_INSTRUCTIONS`, German, informal "du":
  - `beginner`: „Die Nutzer:in fängt gerade mit KI an. Erkläre Fachbegriffe in einfachen Worten, geh in kleinen
    Schritten vor und gib einen Beispiel-Prompt zum Kopieren mit.“
  - `intermediate`: „Die Nutzer:in nutzt KI ab und zu. Setz die Grundlagen voraus, nenne die passende Methode mit
    ihrem Namen und begründe sie in einem Satz.“
  - `advanced`: „Die Nutzer:in nutzt KI regelmäßig. Erkläre keine Grundlagen; nenne fortgeschrittene Techniken und
    die Grenzen der Methode oder des Modells.“
- `build_profile_instructions` appends the text when `ai_experience` is set, in this order: name, position,
  AI experience, answer style. Without it the output is exactly as today.

## Decision: experience vs. answer style
The answer style decides the length, the experience decides the depth. So that „Kurz & prägnant“ (at most three
sentences) and „Einsteiger“ (small steps, example prompt) do not contradict each other, the answer style text stays
last and a fixed sentence follows every experience text: „Halte dabei die vorgegebene Länge ein.“
After the review it is added even without an answer style: the briefing agent also gets these texts and asks for one
or two sentences (`BRIEFING_INSTRUCTIONS`), which the beginner text must not stretch.

## Migration and risk
- No DB change, no contract change. Rollout: the agent can ship before or after AGALL-170; without a value nothing
  changes.
- Security: only fixed texts from this file; the profile value is a `Literal` ID (AGALL-168). No free text added.
- Prompt length: one or two sentences more per request; negligible.

## Technical checks
- `test_profile_instructions_beginner_explains_terms_and_gives_prompt`
- `test_profile_instructions_intermediate_names_method_and_reason`
- `test_profile_instructions_advanced_skips_basics_names_limits`
- `test_profile_instructions_without_ai_experience_unchanged` (exact string as today)
- `test_profile_instructions_experience_before_answer_style_with_length_rule`
- `test_profile_instructions_experience_without_answer_style_keeps_given_length`
- `test_ai_experience_instructions_cover_every_level` (keys equal the `AiExperience` Literal)

## Tasks
- [x] Tests first and watch them fail
- [x] `AI_EXPERIENCE_INSTRUCTIONS` and the length rule in `instructions.py`
- [x] `build_profile_instructions` appends them in the order above
- [x] `agent/README.md`: mention the experience level next to position and answer style
- [x] `make check-agent`, `make check-contracts`
- [x] Move this spec to `changes/archive/`
- [ ] Review (code-reviewer) and second person before merge

## Open questions
- none
