"""Briefing cards on new mails and appointments for the home page (ADR 0006).

Contract stub (AGALL-145): needs a login and answers 501 until AGALL-146 adds the logic.
"""

from fastapi import APIRouter, HTTPException, status

from ..schemas import BriefingOut
from ..security import CurrentUser

router = APIRouter(prefix='/api', tags=['briefings'])
NOT_IMPLEMENTED = 'Noch nicht verfügbar.'


@router.get('/briefings', response_model=list[BriefingOut])
async def list_briefings(user: CurrentUser) -> list[BriefingOut]:
    """Return the person's newest 20 cards from sources they may use, newest first (stub until AGALL-146)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)
