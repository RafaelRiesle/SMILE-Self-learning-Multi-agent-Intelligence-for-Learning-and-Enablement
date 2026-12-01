"""
Home-Überblick aus Artificial Analysis („Welches Modell für welche Aufgabe?" + „Aktuelle KI-Erkenntnisse").

Ein eigener Agent liest über das Artificial-Analysis-MCP die aktuellen Daten und liefert ein fest
definiertes Ergebnis (InsightsResult). So hängt SMILE nicht von den genauen Tool-Namen oder dem
Antwortformat des MCP-Servers ab. Das Backend ruft das höchstens einmal pro Tag auf und speichert es.
"""

from datetime import date
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, Field
from pydantic_ai import Agent

from .settings import get_settings

UseCase = Literal['texts', 'planning', 'documents']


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


class InsightsResult(BaseModel):
    models: list[ModelPick] = Field(description='Genau ein Modell je Einsatzzweck (texts, planning, documents)')
    news: list[NewsItem] = Field(description='Die bis zu 3 neuesten bzw. zuletzt bewerteten Modelle')


INSIGHTS_INSTRUCTIONS = """\
Du erstellst für die Startseite von SMILE (KI-Lernbegleiter) einen aktuellen Überblick aus den Daten
von Artificial Analysis. Nutze dafür die verfügbaren Artificial-Analysis-Tools.

Regeln:
- Verwende ausschließlich Werte, Namen, Daten und Links aus den Tool-Ergebnissen. Erfinde nichts.
  Fehlt eine Angabe, lass das Feld leer.
- „models“: Wähle je Einsatzzweck (texts, planning, documents) genau ein Modell, das in den passenden
  Bewertungen gut abschneidet. Begründe kurz mit einer Kennzahl aus den Daten.
- „news“: die bis zu drei neuesten bzw. zuletzt hinzugekommenen Modelle, neuestes zuerst.
- Schreibe auf Deutsch, kurz und sachlich, in der Du-Form. Keine Rangliste behaupten, die nicht in den Daten steht.
"""

insights_agent = Agent(
    get_settings().insights_model or get_settings().model,
    name='smile-insights',
    output_type=InsightsResult,
    instructions=INSIGHTS_INSTRUCTIONS,
    defer_model_check=True,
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


def sanitize(result: InsightsResult) -> InsightsResult:
    """Ein Modell je Einsatzzweck, max. 3 Meldungen, nur sichere Links und gültige Daten."""
    picks: dict[str, ModelPick] = {}
    for pick in result.models:
        picks.setdefault(pick.use_case, pick.model_copy(update={'url': _safe_url(pick.url)}))
    news = [n.model_copy(update={'url': _safe_url(n.url), 'date': _safe_date(n.date)}) for n in result.news[:3]]
    order = ['texts', 'planning', 'documents']
    return InsightsResult(models=[picks[u] for u in order if u in picks], news=news)
