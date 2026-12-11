"""Log in and out, create an account from an invitation link (AGALL-112) and reset a forgotten password (AGALL-113).

There is no open registration.
"""

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import select

from ..access import Access
from ..db import DbSession
from ..invitations import AccountExistsError, InvalidInvitationError, InvitationRedemption
from ..mail import MailerDep, MailError
from ..models import User
from ..password_reset import TOO_MANY_RESETS, InvalidResetTokenError, PasswordReset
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
INVALID_INVITATION = 'Dieser Einladungslink ist ungültig oder abgelaufen. Bitte frag nach einer neuen Einladung.'
ACCOUNT_EXISTS = 'Für diese Adresse gibt es schon ein Konto. Melde dich an.'
INVALID_INVITATION_DOC = f'The link is unknown, used, revoked or expired ("{INVALID_INVITATION}").'
INVALID_RESET = 'Dieser Link zum Zurücksetzen ist ungültig oder abgelaufen. Bitte fordere einen neuen an.'


@router.post('/login', response_model=MeResponse)
async def login(access: Access, body: LoginRequest, request: Request, response: Response, db: DbSession) -> MeResponse:
    """Log the person in, set the session cookie and return the profile."""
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
    return await build_me(db, user, settings, access)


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
    access: Access, body: InvitationAcceptRequest, request: Request, response: Response, db: DbSession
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
    return await build_me(db, user, settings, access)


@router.post(
    '/password-reset',
    status_code=status.HTTP_202_ACCEPTED,
    responses={429: {'description': f'More than 3 requests for this email within one hour ("{TOO_MANY_RESETS}").'}},
)
async def request_password_reset(
    body: PasswordResetRequest, request: Request, db: DbSession, mailer: MailerDep
) -> None:
    """Send a reset mail if the email belongs to an account; answer the same either way."""
    request.app.state.reset_limiter.hit(body.email)
    try:
        await PasswordReset(db, mailer, request.app.state.settings).request(body.email)
    except MailError:
        # A 503 only for known emails would reveal the account; SmtpMailer has already logged the error type.
        await db.rollback()
        return
    await db.commit()


@router.post(
    '/password-reset/confirm',
    status_code=status.HTTP_204_NO_CONTENT,
    responses={404: {'description': f'The link is unknown, used or expired ("{INVALID_RESET}").'}},
)
async def confirm_password_reset(
    body: PasswordResetConfirm, request: Request, response: Response, db: DbSession, mailer: MailerDep
) -> None:
    """Set a new password with a valid reset link and log the account out on every device."""
    settings = request.app.state.settings
    try:
        user = await PasswordReset(db, mailer, settings).confirm(body.token, body.password)
    except InvalidResetTokenError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, INVALID_RESET) from None
    await db.commit()
    # Whoever was locked out by wrong passwords can log in with the new one right away.
    request.app.state.login_limiter.reset(user.email)
    clear_session_cookie(response, settings)
