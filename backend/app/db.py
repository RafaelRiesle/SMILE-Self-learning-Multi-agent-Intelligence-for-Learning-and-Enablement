"""Datenbank-Verbindung (SQLAlchemy 2, async, asyncpg)."""

from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


def make_engine(url: str) -> AsyncEngine:
    return create_async_engine(url, pool_pre_ping=True)


def make_sessionmaker(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    # expire_on_commit=False: Objekte bleiben nach commit() lesbar (wichtig im async-Betrieb)
    return async_sessionmaker(engine, expire_on_commit=False)


async def get_db(request: Request) -> AsyncIterator[AsyncSession]:
    """FastAPI-Dependency: eine DB-Session pro Anfrage."""
    async with request.app.state.sessionmaker() as session:
        yield session


# Kurzform für Endpunkte:  async def endpoint(db: DbSession): ...
DbSession = Annotated[AsyncSession, Depends(get_db)]
