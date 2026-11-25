from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from smile.agent import agent

app = FastAPI(title="smile")


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


class ChatResponse(BaseModel):
    answer: str


@app.get("/api/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/chat", response_model=ChatResponse)
async def chat(request: ChatRequest) -> ChatResponse:
    try:
        result = await agent.run(
            request.message,
            model_settings={"max_tokens": 400, "temperature": 0.2},
        )
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Agent-Fehler: {error}") from error
    return ChatResponse(answer=result.output)
