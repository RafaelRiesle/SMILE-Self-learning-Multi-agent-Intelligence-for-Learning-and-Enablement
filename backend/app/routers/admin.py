"""User management for admins: grant work data sources per person and assign the admin role.

Contract only (AGALL-100): the routes exist so they appear in openapi.json, require login and answer 501.
AGALL-101 adds the admin check, the logic and one admin_audit_log row per changed value.
"""

import uuid

from fastapi import APIRouter, HTTPException, status

from ..schemas import AdminUserSummary, AdminUserUpdate
from ..security import CurrentUser

router = APIRouter(prefix='/api/admin', tags=['admin'])

NOT_IMPLEMENTED = 'Noch nicht verfügbar.'


@router.get('/users', response_model=list[AdminUserSummary])
async def list_users(user: CurrentUser) -> list[AdminUserSummary]:
    """List every person with admin role and granted work data sources (stub until AGALL-101)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)


@router.patch('/users/{user_id}', response_model=AdminUserSummary)
async def update_user(user_id: uuid.UUID, body: AdminUserUpdate, user: CurrentUser) -> AdminUserSummary:
    """Change a person's admin role or granted work data sources (stub until AGALL-101)."""
    raise HTTPException(status.HTTP_501_NOT_IMPLEMENTED, NOT_IMPLEMENTED)
