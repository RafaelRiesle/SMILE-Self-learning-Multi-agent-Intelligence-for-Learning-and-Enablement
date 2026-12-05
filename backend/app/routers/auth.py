"""Registrieren, Anmelden, Abmelden."""

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from ..db import DbSession
from ..models import User
from ..schemas import LoginRequest, MeResponse, RegisterRequest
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


@router.post('/register', response_model=MeResponse, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, request: Request, response: Response, db: DbSession) -> MeResponse:
    """Create an account, log it in and return its profile."""
    settings = request.app.state.settings
    user = User(email=body.email.lower(), name=body.name, password_hash=hash_password(body.password))
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, 'Für diese E-Mail gibt es schon ein Konto.') from None

    token = await create_session(db, user, settings)
    await db.commit()
    await db.refresh(user, ['services', 'grants'])
    set_session_cookie(response, token, settings)
    return await build_me(db, user, settings)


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
