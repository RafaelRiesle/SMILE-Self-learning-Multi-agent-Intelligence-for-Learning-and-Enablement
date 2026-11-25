from pathlib import Path

PROMPT_DIR = Path(__file__).parent


def load_prompt(name: str, **values: object) -> str:
    template = (PROMPT_DIR / f"{name}.md").read_text(encoding="utf-8")
    return template.format(**values)
