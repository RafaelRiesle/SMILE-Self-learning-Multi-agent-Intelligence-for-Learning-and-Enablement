"""
PydanticAI-Verlauf <-> PostgreSQL.

Der Agent liefert pro Run die neuen Nachrichten als JSON (`new_messages`). Das Backend speichert sie
unverändert als eine Zeile in `agent_turns` (JSONB) und schickt beim nächsten Mal die letzten Turns
als `history` zurück. Das Backend muss das Format nicht verstehen.
Ein Turn beginnt immer mit einer Anfrage – Kürzen in ganzen Turns erzeugt nie einen kaputten Verlauf.
"""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .models import AgentTurn

MAX_TURNS = 20  # so viele Frage-Antwort-Runden bekommt das Modell als Kontext


async def load_history(db: AsyncSession, conversation_id: uuid.UUID) -> list[dict]:
    rows = (
        await db.scalars(
            select(AgentTurn.messages)
            .where(AgentTurn.conversation_id == conversation_id)
            .order_by(AgentTurn.id.desc())
            .limit(MAX_TURNS)
        )
    ).all()
    return [msg for turn in reversed(rows) for msg in turn]
