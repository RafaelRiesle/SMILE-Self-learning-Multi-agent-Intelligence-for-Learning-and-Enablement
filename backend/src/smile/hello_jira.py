import os
import sys

from pydantic_ai import Agent
from pydantic_ai.mcp import MCPToolset

project = os.getenv("JIRA_PROJECT_KEY", "AGALL")
board_id = os.getenv("JIRA_BOARD_ID", "67")
jira = MCPToolset(os.getenv("MCP_JIRA_URL", "http://localhost:9000/mcp"))

agent = Agent(
    "deepseek:deepseek-chat",
    toolsets=[jira],
    instructions=(
        "Du bist smile, ein persönlicher Assistent. Antworte kurz auf Deutsch. "
        f"Das Standard-Jira-Projekt ist {project}, das zugehörige Board {board_id}. "
        "Nutze für Jira-Fragen vorrangig jira_search mit JQL und grenze die Suche immer "  # noqa: E501
        f"auf ein Projekt ein, z. B. 'project = {project}'. "
        "Beispiele: offene Tickets: 'project = AGALL AND statusCategory != Done'; "
        "in Bearbeitung: 'project = AGALL AND statusCategory = \"In Progress\"'; "
        "mir zugewiesen: 'project = AGALL AND assignee = currentUser()'; "
        "aktueller Sprint: 'project = AGALL AND sprint in openSprints()'. "
        "Rufe beim Zählen bis zu 50 Tickets ab (limit 50) und zähle die Ergebnisse selbst, "  # noqa: E501
        "denn die Gesamtzahl wird von Jira nicht geliefert. "
        "Findest du keine Treffer, sag das klar und nenne die verwendete Abfrage."
    ),
)

question = (
    " ".join(sys.argv[1:]) or "Wie viele offene Tickets gibt es im Projekt AGALL?"
)

result = agent.run_sync(
    question,
    model_settings={"max_tokens": 400, "temperature": 0.2},
)

for message in result.all_messages():
    for part in message.parts:
        if type(part).__name__ == "ToolCallPart":
            print(f"Werkzeug: {part.tool_name}  Argumente: {part.args}")

print("\nFrage:", question)
print("Antwort:", result.output)
print(result.usage)
