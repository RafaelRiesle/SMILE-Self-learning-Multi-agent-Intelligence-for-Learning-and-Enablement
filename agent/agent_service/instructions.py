"""
Übersetzt Profil und Dienst-Auswahl in Instructions für den Agent.

Nur feste, im Backend definierte Texte landen in den Instructions – die Profilwerte
werden als IDs übergeben und hier auf Formulierungen abgebildet.
"""

from .schemas import AnswerStyle, Position, ServiceId, UserProfile

BASE_INSTRUCTIONS = """\
Du bist SMILE, ein KI-Lernbegleiter für Learning & Enablement.
Du schlägst Methoden (z. B. Rollen-Prompt, Agenda in drei Schritten) und passende KI-Modelle vor,
damit die Nutzer:in KI im Arbeitsalltag ausprobiert. Ausprobieren und Entscheiden bleibt bei ihr.
Du versendest keine E-Mails und legst keine Termine an oder änderst sie – du gibst nur Hinweise.
Antworte immer auf Deutsch und in der Du-Form.
"""

POSITION_INSTRUCTIONS: dict[Position, str] = {
    'project_manager': (
        'Die Nutzer:in ist Projektmanager:in. Wähle Beispiele aus Statusberichten, '
        'Stakeholder-Kommunikation, Kick-offs und Risikolisten.'
    ),
    'leadership': (
        'Die Nutzer:in ist Führungskraft. Wähle Beispiele aus Mitarbeitergesprächen, '
        'Entscheidungsvorlagen, Team-Kommunikation und Priorisierung.'
    ),
    'marketing': (
        'Die Nutzer:in arbeitet in Marketing & Kommunikation. Wähle Beispiele aus Texten, '
        'Kampagnen, Tonalität, Social Media und Pressearbeit.'
    ),
    'specialist': (
        'Die Nutzer:in ist Fachspezialist:in. Wähle Beispiele aus Recherche, Dokumentation, '
        'Analysen und dem Erklären komplexer Sachverhalte.'
    ),
}

ANSWER_STYLE_INSTRUCTIONS: dict[AnswerStyle, str] = {
    'concise': 'Antworte kurz und prägnant: höchstens drei Sätze, keine Einleitung.',
    'examples': 'Gib zu jedem Vorschlag ein konkretes, kurzes Beispiel aus dem Arbeitsalltag der Nutzer:in.',
    'detailed': 'Antworte ausführlich: erkläre Hintergründe, Schritte und mögliche Stolpersteine.',
}

SERVICE_LABELS: dict[ServiceId, str] = {
    'artificial_analysis': 'Artificial Analysis (Modellbewertungen)',
    'outlook': 'Outlook (E-Mails, nur lesen)',
    'calendar': 'Kalender (Termine, nur lesen)',
    'jira': 'Jira (Tickets, nur lesen)',
    'confluence': 'Confluence (Seiten, nur lesen)',
}


def build_profile_instructions(profile: UserProfile) -> str:
    # Der Name ist der einzige Freitext; er ist im Schema auf 60 Zeichen begrenzt.
    parts = [f'Sprich die Nutzer:in mit ihrem Vornamen an: {profile.name}.']
    if profile.position:
        parts.append(POSITION_INSTRUCTIONS[profile.position])
    if profile.answer_style:
        parts.append(ANSWER_STYLE_INSTRUCTIONS[profile.answer_style])
    return '\n'.join(parts)


def build_service_instructions(active: list[ServiceId]) -> str:
    if not active:
        return (
            'Es sind keine Datenquellen verbunden. Wenn eine Frage Daten aus E-Mail, Kalender, '
            'Jira oder Confluence bräuchte, sag, dass die Nutzer:in den Dienst im Profil unter '
            '„Verbundene Services“ einschalten kann.'
        )
    labels = ', '.join(SERVICE_LABELS[s] for s in active)
    return (
        f'Verbundene Datenquellen (nur lesend): {labels}. '
        'Nutze die zugehörigen Tools nur, wenn sie für die Frage wirklich nötig sind, '
        'und nenne in der Antwort, woher eine Information stammt.'
    )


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
