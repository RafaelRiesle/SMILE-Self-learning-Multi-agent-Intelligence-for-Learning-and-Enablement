"""Connect a person's Microsoft account for briefings on new mails and appointments (ADR 0006).

Connecting needs an admin's grant for Outlook or calendar (ADR 0003). The callback returns to the data sources
settings with ?microsoft=connected or ?microsoft=error; it never shows Microsoft's error text.
"""

import logging
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request, status
from fastapi.responses import RedirectResponse

from ..access import Access, ServiceAccess
from ..db import DbSession
from ..microsoft import GraphError, MicrosoftAuthError, MicrosoftConnections, OAuthStateError
from ..models import User
from ..schemas import MicrosoftConnectionOut, MicrosoftConnectStart, ServiceId
from ..security import CurrentUser

router = APIRouter(prefix='/api/microsoft', tags=['microsoft'])
log = logging.getLogger('smile.microsoft')
NOT_CONFIGURED = 'Die Microsoft-Anbindung ist noch nicht eingerichtet.'
BRIEFING_SOURCES: list[ServiceId] = ['outlook', 'calendar']  # BriefingSource values
# Frontend page the callback returns to: settings section "Datenquellen" (frontend/src/data/settingsItems.js).
SETTINGS_RETURN_PATH = '/einstellungen/datenquellen'
# Microsoft sends code and state, or error, error_description and state (OAuth 2.0 authorization response).
# error_description is deliberately not declared: a long text must not turn the redirect into a 422, and it is never
# read or logged.
OAuthParam = Annotated[str | None, Query(max_length=2048)]


def _connections(request: Request) -> MicrosoftConnections | None:
    """Return the connection service, or None if the Microsoft variables are not set."""
    return request.app.state.microsoft


def _may_connect(access: ServiceAccess, user: User) -> bool:
    """Return True if an admin granted Outlook or calendar to the person."""
    return any(access.is_granted(user, source) for source in BRIEFING_SOURCES)


@router.get('', response_model=MicrosoftConnectionOut)
async def get_connection(user: CurrentUser, db: DbSession) -> MicrosoftConnectionOut:
    """Return whether the person's Microsoft account is connected; never a token."""
    return await MicrosoftConnections.status(db, user.id)


@router.post(
    '/connect',
    response_model=MicrosoftConnectStart,
    responses={
        403: {'description': 'No admin grant for Outlook or calendar.'},
        503: {'description': 'Microsoft sign-in is not configured on this server.'},
    },
)
async def start_connect(access: Access, request: Request, user: CurrentUser, db: DbSession) -> MicrosoftConnectStart:
    """Start the Microsoft sign-in and return the address to navigate to."""
    if not _may_connect(access, user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, access.missing_grant_message(BRIEFING_SOURCES))
    connections = _connections(request)
    if connections is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, NOT_CONFIGURED)
    url = await connections.start(db, user.id)
    await db.commit()
    return MicrosoftConnectStart(authorization_url=url)


@router.get(
    '/callback',
    response_class=RedirectResponse,
    status_code=status.HTTP_302_FOUND,
    responses={
        302: {
            'description': f'Back to {SETTINGS_RETURN_PATH}?microsoft=connected '
            f'or {SETTINGS_RETURN_PATH}?microsoft=error.'
        }
    },
)
async def finish_connect(
    access: Access,
    request: Request,
    user: CurrentUser,
    db: DbSession,
    code: OAuthParam = None,
    state: OAuthParam = None,
    error: OAuthParam = None,
) -> RedirectResponse:
    """Finish the Microsoft sign-in and redirect back to the data sources settings."""
    back = f'{request.app.state.settings.public_url}{SETTINGS_RETURN_PATH}?microsoft='
    connections = _connections(request)
    if connections is None or not state:
        return RedirectResponse(back + 'error', status.HTTP_302_FOUND)
    try:
        verifier = await connections.take_state(db, user.id, state)
        await db.commit()  # the state is used up even if what follows fails
        if error or not code or not _may_connect(access, user):
            raise OAuthStateError
        email, refresh_token_encrypted = await connections.finish(code, verifier)
        await MicrosoftConnections.save(db, user.id, email, refresh_token_encrypted)
        await db.commit()
    except (OAuthStateError, MicrosoftAuthError, GraphError) as exc:
        log.warning('Microsoft sign-in failed for user %s: %s', user.id, type(exc).__name__)
        return RedirectResponse(back + 'error', status.HTTP_302_FOUND)
    return RedirectResponse(back + 'connected', status.HTTP_302_FOUND)


@router.delete('', status_code=status.HTTP_204_NO_CONTENT)
async def disconnect(user: CurrentUser, db: DbSession) -> None:
    """Disconnect the account and delete its tokens, pending sign-ins and briefings."""
    await MicrosoftConnections.disconnect(db, user.id)
    await db.commit()
