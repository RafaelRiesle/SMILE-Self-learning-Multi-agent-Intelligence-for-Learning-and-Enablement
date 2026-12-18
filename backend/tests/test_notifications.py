"""Weekly update: which week is due for a person and what the update says, without database (AGALL-142)."""

from datetime import UTC, date, datetime

from app.notifications import WeeklySchedule, WeeklyUpdateBuilder
from app.schemas import NotificationItem

BERLIN = 'Europe/Berlin'
MODEL = {
    'use_case': 'texts',
    'model': 'DeepSeek V4 Pro',
    'creator': 'DeepSeek',
    'highlight': 'Intelligence Index 71',
    'description': 'Probier es für E-Mails aus.',
    'url': None,
}
NEWS = {
    'date': '2026-12-15',
    'title': 'MAI Code 2.1 ist neu in den Daten.',
    'description': 'Gut für Code.',
    'url': None,
}


def schedule_at(now: datetime) -> WeeklySchedule:
    """Build a schedule whose clock always says `now`."""
    return WeeklySchedule(BERLIN, clock=lambda: now)


# --- due_period ---------------------------------------------------------------------------------


def test_due_period_on_update_day_returns_monday() -> None:
    thursday = datetime(2026, 12, 17, 9, tzinfo=UTC)

    assert schedule_at(thursday).due_period('thursday') == date(2026, 12, 14)


def test_due_period_later_in_same_week_returns_monday() -> None:
    saturday = datetime(2026, 12, 19, 9, tzinfo=UTC)

    assert schedule_at(saturday).due_period('thursday') == date(2026, 12, 14)


def test_due_period_before_update_day_returns_none() -> None:
    wednesday = datetime(2026, 12, 16, 9, tzinfo=UTC)

    assert schedule_at(wednesday).due_period('thursday') is None


def test_due_period_without_update_day_uses_monday() -> None:
    monday = datetime(2026, 12, 14, 9, tzinfo=UTC)

    assert schedule_at(monday).due_period(None) == date(2026, 12, 14)


def test_due_period_counts_week_in_berlin_not_utc() -> None:
    # Sunday 23:30 UTC is already Monday 00:30 in Berlin: the new week has started there.
    sunday_late_utc = datetime(2026, 12, 20, 23, 30, tzinfo=UTC)

    assert schedule_at(sunday_late_utc).due_period('monday') == date(2026, 12, 21)


def test_due_period_sunday_evening_in_berlin_stays_in_old_week() -> None:
    sunday_evening_berlin = datetime(2026, 12, 20, 22, 30, tzinfo=UTC)  # 23:30 in Berlin

    assert schedule_at(sunday_evening_berlin).due_period('monday') == date(2026, 12, 14)


# --- WeeklyUpdateBuilder ------------------------------------------------------------------------


def test_builder_short_lists_model_then_news_without_why() -> None:
    content = WeeklyUpdateBuilder().build({'models': [MODEL], 'news': [NEWS]}, 'short')

    assert content is not None
    assert content.items == [
        NotificationItem(text='DeepSeek V4 Pro von DeepSeek: Intelligence Index 71'),
        NotificationItem(text='MAI Code 2.1 ist neu in den Daten.'),
    ]
    assert content.sources == ['Artificial Analysis']


def test_builder_reasoned_adds_why() -> None:
    content = WeeklyUpdateBuilder().build({'models': [MODEL], 'news': [NEWS]}, 'reasoned')

    assert content is not None
    assert [item.why for item in content.items] == ['Probier es für E-Mails aus.', 'Gut für Code.']


def test_builder_returns_at_most_three_items() -> None:
    content = WeeklyUpdateBuilder().build({'models': [MODEL, MODEL, MODEL], 'news': [NEWS]}, 'short')

    assert content is not None
    assert len(content.items) == 3


def test_builder_model_without_creator_and_highlight_shows_name_only() -> None:
    bare = {**MODEL, 'creator': None, 'highlight': None}

    content = WeeklyUpdateBuilder().build({'models': [bare], 'news': []}, 'short')

    assert content is not None
    assert content.items[0].text == 'DeepSeek V4 Pro'


def test_builder_shortens_long_texts_to_the_contract_limits() -> None:
    long = {**MODEL, 'highlight': 'x' * 400, 'description': 'y' * 700}

    content = WeeklyUpdateBuilder().build({'models': [long], 'news': []}, 'reasoned')

    assert content is not None
    item = content.items[0]
    assert len(item.text) == 300 and item.text.endswith('…')
    assert item.why is not None and len(item.why) == 500


def test_builder_without_models_and_news_returns_none() -> None:
    assert WeeklyUpdateBuilder().build({'models': [], 'news': []}, 'short') is None
