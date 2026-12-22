"""
Home-Überblick aus Artificial Analysis („Welches Modell für welche Aufgabe?" + „Aktuelle KI-Erkenntnisse").

Der InsightsAgent (agents/insights.py) liest über das Artificial-Analysis-MCP die aktuellen Daten und liefert ein fest
definiertes Ergebnis (InsightsDraft), das sanitize() zu InsightsResult bereinigt. So hängt SMILE nicht von den genauen
Tool-Namen oder dem Antwortformat des MCP-Servers ab. Das Backend ruft das höchstens einmal pro Tag ab
und speichert es.
"""

from datetime import date
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, Field

UseCase = Literal['texts', 'planning', 'documents']
FeatureProduct = Literal['teams', 'outlook', 'word', 'excel', 'powerpoint', 'copilot']
TRY_PROMPT_MAX = 200  # same limit as InsightsFeature/InsightsNews.try_prompt in backend/app/schemas.py
MAX_FEATURES = 3  # same limit as InsightsResponse.features in backend/app/schemas.py


# ModelPick, NewsItem, FeatureItem, InsightsDraft and FeaturesDraft are the models' output schemas: a class docstring
# would become part of the schema the model sees, so they deliberately have none and describe themselves through
# German field descriptions.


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
    title: str = Field(
        description='Kurze Überschrift auf Deutsch: was du jetzt besser machen kannst, '
        'z. B. „Lange PDFs zuverlässiger zusammenfassen“ – kein Modellname, keine Rangliste'
    )
    description: str = Field(description='1 Satz auf Deutsch, Du-Form: welches Modell das kann und woran man es sieht')
    url: str | None = Field(default=None, description='Link bei Artificial Analysis, nur aus den Daten')
    try_prompt: str | None = Field(
        default=None,
        description='Eine Frage auf Deutsch, Du-Form, max. 200 Zeichen, mit der man das im Chat gleich ausprobiert',
    )


class FeatureItem(BaseModel):
    product: FeatureProduct = Field(description='Microsoft-365-Produkt der Funktion')
    title: str = Field(description='Kurze Überschrift auf Deutsch: was ist neu')
    benefit: str = Field(description='1 Satz auf Deutsch, Du-Form: was bringt dir das im Arbeitsalltag')
    try_prompt: str = Field(description='Eine Frage auf Deutsch, Du-Form, max. 200 Zeichen, zum Ausprobieren im Chat')
    url: str | None = Field(default=None, description='Link zu learn.microsoft.com, nur aus den Tool-Ergebnissen')


class InsightsDraft(BaseModel):
    models: list[ModelPick] = Field(description='Genau ein Modell je Einsatzzweck (texts, planning, documents)')
    news: list[NewsItem] = Field(description='Die bis zu 3 neuesten bzw. zuletzt bewerteten Modelle')


class FeaturesDraft(BaseModel):
    features: list[FeatureItem] = Field(
        description='1 bis 3 neue Funktionen aus Microsoft 365 mit KI-Bezug, neueste zuerst; nichts gefunden: leer'
    )


class InsightsResult(InsightsDraft):
    """Return the cleaned overview that POST /insights sends to the backend."""

    # Not part of InsightsDraft: a separate run with Microsoft Learn fills them (FeaturesDraft), so a Learn error
    # cannot break models and news.
    features: list[FeatureItem] = Field(default_factory=list, max_length=MAX_FEATURES)


AA_LINK_HOSTS = frozenset({'artificialanalysis.ai', 'www.artificialanalysis.ai'})
LEARN_LINK_HOSTS = frozenset({'learn.microsoft.com'})


def _safe_url(url: str | None, hosts: frozenset[str] = AA_LINK_HOSTS) -> str | None:
    """Keep only https links to the source's own hosts, so made-up or foreign links are dropped."""
    if not url:
        return None
    parts = urlsplit(url)
    return url if parts.scheme == 'https' and parts.hostname in hosts else None


def _safe_date(value: str | None) -> str | None:
    try:
        return date.fromisoformat(value[:10]).isoformat() if value else None
    except ValueError:
        return None


def _safe_try_prompt(value: str | None) -> str | None:
    """Keep a try-it prompt only if it is not blank and fits the contract limit."""
    text = (value or '').strip()
    return text if text and len(text) <= TRY_PROMPT_MAX else None


def _safe_features(features: FeaturesDraft | None) -> list[FeatureItem]:
    """Keep at most 3 features with a valid try-it question and only Microsoft Learn links."""
    kept = []
    for item in features.features if features else []:
        prompt = _safe_try_prompt(item.try_prompt)
        if prompt:  # a feature card needs its question; a cut-off question would read badly
            kept.append(item.model_copy(update={'try_prompt': prompt, 'url': _safe_url(item.url, LEARN_LINK_HOSTS)}))
    return kept[:MAX_FEATURES]


def sanitize(result: InsightsDraft, features: FeaturesDraft | None = None) -> InsightsResult:
    """Keep one model per use case, at most 3 news and 3 features, safe links, valid dates and short questions."""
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
    return InsightsResult(models=[picks[u] for u in order if u in picks], news=news, features=_safe_features(features))
