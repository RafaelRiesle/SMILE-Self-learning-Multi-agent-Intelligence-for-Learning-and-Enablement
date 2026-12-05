"""UserAdministration checks the actor's admin role under the row lock, not only at the start of the request."""

import asyncio
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.admin import ActorNotAdminError, UserAdministration
from app.db import make_engine, make_sessionmaker
from app.models import AdminAuditEntry, User
from app.schemas import AdminUserUpdate
from app.settings import Settings

from .conftest import fetch_all, register


def update_as(settings: Settings, actor_id: str, target_id: str, change: AdminUserUpdate) -> None:
    """Run UserAdministration.update_user in its own session and commit."""

    async def run() -> None:
        engine = make_engine(settings.database_url)
        try:
            async with make_sessionmaker(engine)() as db:
                await UserAdministration(db).update_user(uuid.UUID(target_id), change, actor_id=uuid.UUID(actor_id))
                await db.commit()
        finally:
            await engine.dispose()

    asyncio.run(run())


def test_update_by_actor_without_admin_role_raises(client: TestClient, settings: Settings) -> None:
    # Like an admin demoted by someone else after current_admin let their request through.
    actor_id = register(client)['id']
    target_id = register(client, email='kim@example.com', name='Kim')['id']

    with pytest.raises(ActorNotAdminError):
        update_as(settings, actor_id, target_id, AdminUserUpdate(is_admin=True))

    assert fetch_all(settings, select(User.is_admin)) == [False, False]
    assert fetch_all(settings, select(AdminAuditEntry)) == []
