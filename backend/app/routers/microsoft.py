"""Connect a person's Microsoft account for briefings on new mails and appointments (ADR 0006).

Contract stubs (AGALL-145): every endpoint needs a login and answers 501 until AGALL-146 adds the logic.
"""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import RedirectResponse

from ..schemas import MicrosoftConnectionOut, MicrosoftConnectStart
from ..security import CurrentUser

router = APIRouter(prefix='/api/microsoft', tags=['microsoft'])
NOT_IMPLEMENTED = 'Noch nicht verfügbar.'
# Frontend page the callback returns to: settings section "Datenquellen" (frontend/src/data/settingsItems.js).
SETTINGS_RETURN_PATH = '/einstellungen/datenquellen'
# Microsoft sends either code and state, or error and error_description (OAuth 2.0 authorization response).
OAuthParam = Annotated[str | None, Query(max_length=2048)]


@router.get('', response_model=MicrosoftConnectionOut)
async def get_connection(user: CurrentUser) -> MicrosoftConnectionOut:
    """Return whether the person's Microsoft account is connected (stub until AGALL-146)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)


@router.post(
    '/connect',
    response_model=MicrosoftConnectStart,
    responses={403: {'description': 'No admin grant for Outlook or calendar.'}},
)
async def start_connect(user: CurrentUser) -> MicrosoftConnectStart:
    """Start the Microsoft sign-in and return the address to navigate to (stub until AGALL-146)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)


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
    user: CurrentUser,
    code: OAuthParam = None,
    state: OAuthParam = None,
    error: OAuthParam = None,
) -> RedirectResponse:
    """Finish the Microsoft sign-in and redirect back to the profile (stub until AGALL-146)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)


@router.delete('', status_code=status.HTTP_204_NO_CONTENT)
async def disconnect(user: CurrentUser) -> None:
    """Disconnect the account and delete its tokens and briefings (stub until AGALL-146)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)
