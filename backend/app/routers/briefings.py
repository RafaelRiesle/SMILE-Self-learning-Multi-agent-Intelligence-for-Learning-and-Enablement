"""Briefing cards on new mails and appointments for the home page (ADR 0006).

Cards come from BriefingWatcher (app/briefings.py); a card is shown only while its source is usable (ADR 0003).
"""

from fastapi import APIRouter
from sqlalchemy import select

from ..access import Access
from ..db import DbSession
from ..models import WorkBriefing
from ..schemas import BriefingOut
from ..security import CurrentUser

router = APIRouter(prefix='/api', tags=['briefings'])
MAX_CARDS = 20


@router.get('/briefings', response_model=list[BriefingOut])
async def list_briefings(access: Access, user: CurrentUser, db: DbSession) -> list[BriefingOut]:
    """Return the person's newest 20 cards from sources they may use, newest first."""
    sources = [source for source in access.usable(user) if source in ('outlook', 'calendar')]
    if not sources:
        return []
    cards = await db.scalars(
        select(WorkBriefing)
        .where(WorkBriefing.user_id == user.id, WorkBriefing.source.in_(sources))
        .order_by(WorkBriefing.created_at.desc(), WorkBriefing.id)
        .limit(MAX_CARDS)
    )
    return [BriefingOut.model_validate(card) for card in cards]
