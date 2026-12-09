"""Log in and out, and create an account from an invitation link (AGALL-112); there is no open registration."""

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import select

from ..db import DbSession
from ..invitations import AccountExistsError, InvalidInvitationError, InvitationRedemption
from ..models import User
from ..schemas import (
    InvitationAcceptRequest,
    InvitationCheckRequest,
    InvitationInfo,
    LoginRequest,
    MeResponse,
    PasswordResetConfirm,
    PasswordResetRequest,
)
from ..security import (
    clear_session_cookie,
    create_session,
    delete_session,
    hash_password,
    needs_rehash,
    set_session_cookie,
    verify_password,
)
from .me import build_me

router = APIRouter(prefix='/api/auth', tags=['auth'])
NOT_IMPLEMENTED = 'Noch nicht verfügbar.'
INVALID_INVITATION = 'Dieser Einladungslink ist ungültig oder abgelaufen. Bitte frag nach einer neuen Einladung.'
ACCOUNT_EXISTS = 'Für diese Adresse gibt es schon ein Konto. Melde dich an.'
INVALID_INVITATION_DOC = f'The link is unknown, used, revoked or expired ("{INVALID_INVITATION}").'


@router.post('/login', response_model=MeResponse)
async def login(body: LoginRequest, request: Request, response: Response, db: DbSession):
    settings = request.app.state.settings
    limiter = request.app.state.login_limiter
    email = body.email.lower()
    limiter.check(email)

    user = await db.scalar(select(User).where(User.email == email))
    # verify_password runs before the None check so unknown emails take as long as wrong passwords.
    if not verify_password(user.password_hash if user else None, body.password) or user is None:
        limiter.fail(email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, 'E-Mail oder Passwort ist falsch.')

    limiter.reset(email)
    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(body.password)
    token = await create_session(db, user, settings)
    await db.commit()
    set_session_cookie(response, token, settings)
    return await build_me(db, user, settings)


@router.post('/logout', status_code=status.HTTP_204_NO_CONTENT)
async def logout(request: Request, response: Response, db: DbSession):
    settings = request.app.state.settings
    await delete_session(db, request.cookies.get(settings.cookie_name))
    await db.commit()
    clear_session_cookie(response, settings)


@router.post(
    '/invitations/check', response_model=InvitationInfo, responses={404: {'description': INVALID_INVITATION_DOC}}
)
async def check_invitation(body: InvitationCheckRequest, db: DbSession) -> InvitationInfo:
    """Tell the registration page which email a valid invitation link is for and until when it works."""
    try:
        invitation = await InvitationRedemption(db).check(body.token)
    except InvalidInvitationError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, INVALID_INVITATION) from None
    return InvitationInfo.model_validate(invitation)


@router.post(
    '/invitations/accept',
    response_model=MeResponse,
    status_code=status.HTTP_201_CREATED,
    responses={
        404: {'description': INVALID_INVITATION_DOC},
        409: {'description': f'An account with the invited email already exists ("{ACCOUNT_EXISTS}").'},
    },
)
async def accept_invitation(
    body: InvitationAcceptRequest, request: Request, response: Response, db: DbSession
) -> MeResponse:
    """Create the invited person's account from a valid link, log it in and return its profile."""
    settings = request.app.state.settings
    try:
        user = await InvitationRedemption(db).accept(body.token, body.name, body.password, body.privacy_accepted)
    except InvalidInvitationError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, INVALID_INVITATION) from None
    except AccountExistsError:
        raise HTTPException(status.HTTP_409_CONFLICT, ACCOUNT_EXISTS) from None

    token = await create_session(db, user, settings)
    await db.commit()
    await db.refresh(user, ['services', 'grants'])
    set_session_cookie(response, token, settings)
    return await build_me(db, user, settings)


@router.post('/password-reset', status_code=status.HTTP_202_ACCEPTED)
async def request_password_reset(body: PasswordResetRequest) -> None:
    """Send a reset mail if the email belongs to an account; answer the same either way (stub until AGALL-113)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)


@router.post('/password-reset/confirm', status_code=status.HTTP_204_NO_CONTENT)
async def confirm_password_reset(body: PasswordResetConfirm) -> None:
    """Set a new password with a valid reset token and log out every session (stub until AGALL-113)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)
