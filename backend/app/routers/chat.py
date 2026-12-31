"""
Chat mit SMILE.

Ablauf je Nachricht:
 1. Gespräch laden (nur eigenes) bzw. später neu anlegen, Verlauf aus agent_turns lesen
 2. Profil + eingeschaltete Dienste kommen aus der DB (nicht vom Client)
    (work data sources only with an admin's grant, ADR 0003)
 3. Agent-Service aufrufen – OHNE offene DB-Transaktion (LLM-Antworten können dauern)
 4. Frage, Antwort und neuen Verlauf in einer Transaktion speichern
"""

from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, Request

from ..access import Access
from ..agent_client import AgentClient, AgentError
from ..db import DbSession
from ..history import load_history
from ..models import AgentTurn, ChatMessage, Conversation
from ..schemas import ChatRequest, ChatResponse
from ..security import CurrentUser
from .conversations import get_own_conversation

router = APIRouter(prefix='/api', tags=['chat'])


@router.post('/chat', response_model=ChatResponse)
async def chat(access: Access, body: ChatRequest, request: Request, user: CurrentUser, db: DbSession) -> ChatResponse:
    """Answer a chat message via the agent with the profile and usable data sources from the DB, then store it."""
    agent: AgentClient = request.app.state.agent

    conversation = await get_own_conversation(db, user, body.conversation_id) if body.conversation_id else None
    history = await load_history(db, conversation.id) if conversation else []

    profile = {
        'name': user.name,
        'position': user.position,
        'answer_style': user.answer_style,
        'update_day': user.update_day,
        'ai_experience': user.ai_experience,
    }

    # Kontext (Beispiel-Mail/-Termin) gehört in die Nutzernachricht, nicht in die Instructions
    prompt = body.message
    if body.context:
        c = body.context
        prompt = f'Kontext ({c.source}): {c.title} – {c.detail}\n\nFrage: {body.message}'

    services = access.usable(user)  # switched on AND (public OR granted by an admin)

    await db.commit()  # Lese-Transaktion beenden, Verbindung freigeben, bevor das LLM antwortet
    try:
        result = await agent.run(prompt=prompt, profile=profile, enabled_services=services, history=history)
    except AgentError as exc:
        raise HTTPException(exc.status_code, exc.message) from exc

    if conversation is None:
        title = body.context.title if body.context else body.message
        conversation = Conversation(user_id=user.id, title=title[:120], scenario=body.scenario)
        db.add(conversation)
        await db.flush()
    else:
        db.add(conversation)
        conversation.updated_at = datetime.now(UTC)

    active = result.get('active_services', [])
    db.add_all(
        [
            ChatMessage(conversation_id=conversation.id, role='user', text=body.message),
            ChatMessage(
                conversation_id=conversation.id,
                role='smile',
                text=result['text'],
                why=result.get('why'),
                method=result.get('method'),
                recommended_model=result.get('recommended_model'),
                active_services=active,
            ),
            AgentTurn(conversation_id=conversation.id, messages=result['new_messages']),
        ]
    )
    await db.commit()

    return ChatResponse(
        conversation_id=conversation.id,
        text=result['text'],
        why=result.get('why'),
        method=result.get('method'),
        recommended_model=result.get('recommended_model'),
        active_services=active,
    )
