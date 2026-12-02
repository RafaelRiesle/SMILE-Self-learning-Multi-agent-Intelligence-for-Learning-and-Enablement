"""Gesprächsverläufe der eingeloggten Nutzer:in (nur eigene!)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import DbSession
from ..models import ChatMessage, Conversation, MethodApplication, User
from ..schemas import ChatMessageOut, ConversationDetail, ConversationSummary
from ..security import CurrentUser

router = APIRouter(prefix='/api/conversations', tags=['conversations'])


async def get_own_conversation(db: AsyncSession, user: User, conversation_id: uuid.UUID) -> Conversation:
    """Lädt ein Gespräch NUR, wenn es der Nutzer:in gehört – sonst 404 (kein Hinweis auf fremde IDs)."""
    conversation = await db.scalar(
        select(Conversation).where(Conversation.id == conversation_id, Conversation.user_id == user.id)
    )
    if not conversation:
        raise HTTPException(status.HTTP_404_NOT_FOUND, 'Gespräch nicht gefunden.')
    return conversation


@router.get('', response_model=list[ConversationSummary])
async def list_conversations(user: CurrentUser, db: DbSession, limit: Annotated[int, Query(ge=1, le=100)] = 20):
    rows = await db.scalars(
        select(Conversation)
        .where(Conversation.user_id == user.id)
        .order_by(Conversation.updated_at.desc())
        .limit(limit)
    )
    return rows.all()


@router.get('/{conversation_id}', response_model=ConversationDetail)
async def get_conversation(conversation_id: uuid.UUID, user: CurrentUser, db: DbSession):
    conversation = await get_own_conversation(db, user, conversation_id)
    messages = await db.scalars(
        select(ChatMessage).where(ChatMessage.conversation_id == conversation.id).order_by(ChatMessage.id)
    )
    applied = await db.scalars(
        select(MethodApplication.method).where(MethodApplication.conversation_id == conversation.id).distinct()
    )
    return ConversationDetail(
        id=conversation.id,
        title=conversation.title,
        scenario=conversation.scenario,
        updated_at=conversation.updated_at,
        messages=[ChatMessageOut.model_validate(m) for m in messages],
        applied_methods=list(applied),
    )


@router.delete('/{conversation_id}', status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(conversation_id: uuid.UUID, user: CurrentUser, db: DbSession):
    conversation = await get_own_conversation(db, user, conversation_id)
    await db.execute(delete(Conversation).where(Conversation.id == conversation.id))  # Nachrichten per CASCADE
    await db.commit()
