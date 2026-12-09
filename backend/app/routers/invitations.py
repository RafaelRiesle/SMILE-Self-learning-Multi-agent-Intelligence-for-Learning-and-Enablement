"""Invitations for admins: invite a person by email, list open invitations, resend and revoke them.

Contract only (AGALL-109): the routes exist so they appear in openapi.json, require an admin and answer 501.
AGALL-111 adds the logic.
"""

import uuid

from fastapi import APIRouter, HTTPException, status

from ..schemas import InvitationCreate, InvitationSummary
from ..security import CurrentAdmin

router = APIRouter(
    prefix='/api/admin/invitations',
    tags=['admin'],
    responses={403: {'description': 'The logged-in user is not an admin ("Nur für Admins.").'}},
)

NOT_IMPLEMENTED = 'Noch nicht verfügbar.'


@router.post('', response_model=InvitationSummary, status_code=status.HTTP_201_CREATED)
async def create_invitation(body: InvitationCreate, admin: CurrentAdmin) -> InvitationSummary:
    """Invite one email address of an allowed domain (stub until AGALL-111)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)


@router.get('', response_model=list[InvitationSummary])
async def list_invitations(admin: CurrentAdmin) -> list[InvitationSummary]:
    """List invitations that are neither accepted nor revoked (stub until AGALL-111)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)


@router.post('/{invitation_id}/resend', response_model=InvitationSummary)
async def resend_invitation(invitation_id: uuid.UUID, admin: CurrentAdmin) -> InvitationSummary:
    """Send a new link for an open invitation and invalidate the old one (stub until AGALL-111)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)


@router.delete('/{invitation_id}', status_code=status.HTTP_204_NO_CONTENT)
async def revoke_invitation(invitation_id: uuid.UUID, admin: CurrentAdmin) -> None:
    """Revoke an open invitation so its link no longer works (stub until AGALL-111)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)
