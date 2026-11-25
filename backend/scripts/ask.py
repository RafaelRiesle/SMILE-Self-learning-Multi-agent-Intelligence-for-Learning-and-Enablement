import asyncio
import sys

from smile.agents.smile_agent import SmileAgent
from smile.config import get_settings


async def main() -> None:
    question = " ".join(sys.argv[1:]) or "Welche Tickets sind offen?"

    async with SmileAgent(get_settings()) as agent:
        result = await agent.ask(question)

    for message in result.all_messages():
        for part in message.parts:
            if type(part).__name__ == "ToolCallPart":
                print(f"Werkzeug: {part.tool_name}  Argumente: {part.args}")

    print("\nFrage:", question)
    print("Antwort:", result.output)
    print(result.usage)


asyncio.run(main())
