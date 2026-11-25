from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

from smile.agents.smile_agent import SmileAgent
from smile.config import get_settings


@asynccontextmanager
async def lifespan(app: FastAPI):  # noqa: ANN201
    async with SmileAgent(get_settings()) as agent:
        app.state.agent = agent
        yield


app = FastAPI(title="smile", lifespan=lifespan)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


class ChatResponse(BaseModel):
    answer: str


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/chat", response_model=ChatResponse)
async def chat(body: ChatRequest, request: Request) -> ChatResponse:
    agent: SmileAgent = request.app.state.agent
    try:
        result = await agent.ask(body.message)
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Agent-Fehler: {error}") from error
    return ChatResponse(answer=result.output)
