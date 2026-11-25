import asyncio
import os

from fastmcp import Client

URL = os.getenv("MCP_JIRA_URL", "http://localhost:9000/mcp")
PROJECT = os.getenv("JIRA_PROJECT_KEY", "AGALL")
BOARD_ID = os.getenv("JIRA_BOARD_ID", "67")


async def call(client: Client, title: str, tool: str, args: dict) -> None:
    print(f"\n=== {title} ===")
    try:
        result = await client.call_tool(tool, args)
        for item in result.content:
            print(getattr(item, "text", item))
    except Exception as error:
        print(f"Fehler: {error}")


async def main() -> None:
    async with Client(URL) as client:
        tools = await client.list_tools()
        print(f"Verbunden mit {URL}")
        print(f"{len(tools)} Werkzeuge verfügbar:")
        for tool in tools:
            print("  -", tool.name)

        await call(
            client,
            f"Die 5 zuletzt geänderten Tickets in {PROJECT}",
            "jira_search",
            {
                "jql": f"project = {PROJECT} ORDER BY updated DESC",
                "fields": "summary,status,assignee",
                "limit": 5,
            },
        )

        await call(
            client,
            f"Alle Sprints auf Board {BOARD_ID}",
            "jira_get_sprints_from_board",
            {"board_id": BOARD_ID},
        )


asyncio.run(main())
