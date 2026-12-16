"""Invitations for admins: invite a person by email, list open invitations, resend and revoke them.

The logic lives in app/invitations.py; this router maps its errors to status codes and commits. A failed mail
raises MailError before the commit, so nothing is stored and create_app answers 503.
"""

import uuid

from fastapi import APIRouter, HTTPException, Request, status

from ..db import DbSession
from ..invitations import (
    AccountExistsError,
    DomainNotAllowedError,
    InvitationService,
    OpenInvitationExistsError,
    UnknownInvitationError,
)
from ..mail import MailerDep
from ..schemas import InvitationCreate, InvitationSummary
from ..security import CurrentAdmin

router = APIRouter(
    prefix='/api/admin/invitations',
    tags=['admin'],
    responses={403: {'description': 'The logged-in user is not an admin ("Nur für Admins.").'}},
)

DOMAIN_NOT_ALLOWED = 'Diese Adresse liegt nicht in einer erlaubten Domain.'
ACCOUNT_EXISTS = 'Für diese Adresse gibt es schon ein Konto.'
OPEN_INVITATION_EXISTS = 'Für diese Adresse gibt es schon eine offene Einladung. Du kannst sie erneut senden.'
UNKNOWN_INVITATION = 'Einladung nicht gefunden.'
MAIL_FAILED_DOC = 'The mail could not be sent; nothing was changed.'
NOT_FOUND_DOC = f'No open invitation with this id ("{UNKNOWN_INVITATION}").'


def _service(request: Request, db: DbSession, mailer: MailerDep) -> InvitationService:
    """Build the service for this request from the app's settings and mailer."""
    return InvitationService(db, mailer, request.app.state.settings)


@router.post(
    '',
    response_model=InvitationSummary,
    status_code=status.HTTP_201_CREATED,
    responses={
        400: {'description': f'The domain is not in INVITE_DOMAINS ("{DOMAIN_NOT_ALLOWED}").'},
        409: {'description': 'An account or an open invitation already exists for this email.'},
        503: {'description': MAIL_FAILED_DOC},
    },
)
async def create_invitation(
    body: InvitationCreate, admin: CurrentAdmin, request: Request, db: DbSession, mailer: MailerDep
) -> InvitationSummary:
    """Invite one email address of an allowed domain and send the personal link."""
    try:
        invitation = await _service(request, db, mailer).create(body.email, actor_id=admin.id)
    except DomainNotAllowedError:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, DOMAIN_NOT_ALLOWED) from None
    except AccountExistsError:
        raise HTTPException(status.HTTP_409_CONFLICT, ACCOUNT_EXISTS) from None
    except OpenInvitationExistsError:
        raise HTTPException(status.HTTP_409_CONFLICT, OPEN_INVITATION_EXISTS) from None
    await db.commit()
    return InvitationSummary.model_validate(invitation)


@router.get('', response_model=list[InvitationSummary])
async def list_invitations(
    admin: CurrentAdmin, request: Request, db: DbSession, mailer: MailerDep
) -> list[InvitationSummary]:
    """List invitations that are neither accepted nor revoked, expired ones included, newest first."""
    invitations = await _service(request, db, mailer).list_open()
    return [InvitationSummary.model_validate(i) for i in invitations]


@router.post(
    '/{invitation_id}/resend',
    response_model=InvitationSummary,
    responses={404: {'description': NOT_FOUND_DOC}, 503: {'description': MAIL_FAILED_DOC}},
)
async def resend_invitation(
    invitation_id: uuid.UUID, admin: CurrentAdmin, request: Request, db: DbSession, mailer: MailerDep
) -> InvitationSummary:
    """Send a new link for an open invitation and invalidate the old one."""
    try:
        invitation = await _service(request, db, mailer).resend(invitation_id, actor_id=admin.id)
    except UnknownInvitationError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, UNKNOWN_INVITATION) from None
    await db.commit()
    return InvitationSummary.model_validate(invitation)


@router.delete(
    '/{invitation_id}', status_code=status.HTTP_204_NO_CONTENT, responses={404: {'description': NOT_FOUND_DOC}}
)
async def revoke_invitation(
    invitation_id: uuid.UUID, admin: CurrentAdmin, request: Request, db: DbSession, mailer: MailerDep
) -> None:
    """Revoke an open invitation so its link no longer works."""
    try:
        await _service(request, db, mailer).revoke(invitation_id, actor_id=admin.id)
    except UnknownInvitationError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, UNKNOWN_INVITATION) from None
    await db.commit()
