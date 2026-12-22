"""
Home-Überblick aus Artificial Analysis („Welches Modell für welche Aufgabe?" + „Aktuelle KI-Erkenntnisse").

Der InsightsAgent (agents/insights.py) liest über das Artificial-Analysis-MCP die aktuellen Daten und liefert ein fest
definiertes Ergebnis (InsightsResult). So hängt SMILE nicht von den genauen Tool-Namen oder dem
Antwortformat des MCP-Servers ab. Das Backend ruft das höchstens einmal pro Tag auf und speichert es.
"""

from datetime import date
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, Field

UseCase = Literal['texts', 'planning', 'documents']
FeatureProduct = Literal['teams', 'outlook', 'word', 'excel', 'powerpoint', 'copilot']
TRY_PROMPT_MAX = 200  # same limit as InsightsFeature/InsightsNews.try_prompt in backend/app/schemas.py


class ModelPick(BaseModel):
    use_case: UseCase = Field(
        description='texts = E-Mails & Texte schreiben/überarbeiten; planning = Agenden, Planung, strukturiertes '
        'Denken; documents = Dokumente, Bilder, Medien und lange Inhalte erschließen'
    )
    model: str = Field(description='Modellname genau wie bei Artificial Analysis')
    creator: str | None = Field(default=None, description='Anbieter, z. B. Anthropic, OpenAI, DeepSeek')
    highlight: str | None = Field(
        default=None,
        description='Kennzahl aus den Daten, die die Wahl begründet, z. B. „Intelligence Index 71“',
    )
    description: str = Field(description='1–2 kurze Sätze auf Deutsch, Du-Form: wofür ausprobieren und warum')
    url: str | None = Field(default=None, description='Link zur Modellseite bei Artificial Analysis, nur aus den Daten')


class NewsItem(BaseModel):
    date: str | None = Field(default=None, description='Datum im Format JJJJ-MM-TT, nur wenn in den Daten vorhanden')
    title: str = Field(description='Kurze Überschrift auf Deutsch, z. B. „DeepSeek V4 Pro neu bewertet“')
    description: str = Field(description='1 Satz auf Deutsch: was ist neu und wobei schneidet es gut ab')
    url: str | None = Field(default=None, description='Link bei Artificial Analysis, nur aus den Daten')
    try_prompt: str | None = Field(
        default=None,
        description='Optional: eine Frage auf Deutsch, Du-Form, max. 200 Zeichen, mit der man das im Chat ausprobiert',
    )


class FeatureItem(BaseModel):
    product: FeatureProduct = Field(description='Microsoft-365-Produkt der Funktion')
    title: str = Field(description='Kurze Überschrift auf Deutsch: was ist neu')
    benefit: str = Field(description='1 Satz auf Deutsch, Du-Form: was bringt dir das im Arbeitsalltag')
    try_prompt: str = Field(description='Eine Frage auf Deutsch, Du-Form, max. 200 Zeichen, zum Ausprobieren im Chat')
    url: str | None = Field(default=None, description='Link zur Microsoft-Dokumentation, nur aus den Daten')


class InsightsResult(BaseModel):
    models: list[ModelPick] = Field(description='Genau ein Modell je Einsatzzweck (texts, planning, documents)')
    news: list[NewsItem] = Field(description='Die bis zu 3 neuesten bzw. zuletzt bewerteten Modelle')
    features: list[FeatureItem] = Field(
        default_factory=list,
        description='Neue Funktionen aus Microsoft 365 – nur aus Microsoft-Daten, sonst leer lassen',
    )


ALLOWED_LINK_HOSTS = {'artificialanalysis.ai', 'www.artificialanalysis.ai'}


def _safe_url(url: str | None) -> str | None:
    """Nur https-Links zu Artificial Analysis – schützt vor erfundenen oder fremden Links."""
    if not url:
        return None
    parts = urlsplit(url)
    return url if parts.scheme == 'https' and parts.hostname in ALLOWED_LINK_HOSTS else None


def _safe_date(value: str | None) -> str | None:
    try:
        return date.fromisoformat(value[:10]).isoformat() if value else None
    except ValueError:
        return None


def _safe_try_prompt(value: str | None) -> str | None:
    """Keep a try-it prompt only if it is not blank and fits the contract limit."""
    text = (value or '').strip()
    return text if text and len(text) <= TRY_PROMPT_MAX else None


def sanitize(result: InsightsResult) -> InsightsResult:
    """Keep one model per use case, at most 3 news items, safe links, valid dates and short try-it prompts."""
    picks: dict[str, ModelPick] = {}
    for pick in result.models:
        picks.setdefault(pick.use_case, pick.model_copy(update={'url': _safe_url(pick.url)}))
    news = [
        n.model_copy(
            update={'url': _safe_url(n.url), 'date': _safe_date(n.date), 'try_prompt': _safe_try_prompt(n.try_prompt)}
        )
        for n in result.news[:3]
    ]
    order = ['texts', 'planning', 'documents']
    # AGALL-165: no Microsoft source yet, so any feature would be made up; AGALL-166 brings the source and link check.
    return InsightsResult(models=[picks[u] for u in order if u in picks], news=news, features=[])
