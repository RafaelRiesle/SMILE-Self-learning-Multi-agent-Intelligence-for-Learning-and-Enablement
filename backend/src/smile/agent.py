import os

from pydantic_ai import Agent
from pydantic_ai.mcp import MCPToolset

PROJECT = os.getenv("JIRA_PROJECT_KEY", "AGALL")
BOARD_ID = os.getenv("JIRA_BOARD_ID", "67")
MCP_JIRA_URL = os.getenv("MCP_JIRA_URL", "http://localhost:9000/mcp")
LLM_MODEL = os.getenv("LLM_MODEL", "deepseek:deepseek-chat")

jira = MCPToolset(MCP_JIRA_URL)

agent = Agent(
    LLM_MODEL,
    toolsets=[jira],
    instructions=(
        "Du bist smile, ein persönlicher KI-Assistent für den Alltag. Antworte kurz auf Deutsch. "  # noqa: E501
        f"Das Standard-Jira-Projekt ist {PROJECT}, das zugehörige Board hat die ID {BOARD_ID}. "  # noqa: E501
        "Nutze für Jira-Fragen vorrangig jira_search mit JQL und grenze die Suche immer "  # noqa: E501
        f"auf ein Projekt ein, z. B. 'project = {PROJECT}'. "
        f"Beispiele: offene Tickets: 'project = {PROJECT} AND statusCategory != Done'; "
        f"in Bearbeitung: 'project = {PROJECT} AND statusCategory = \"In Progress\"'; "
        f"mir zugewiesen: 'project = {PROJECT} AND assignee = currentUser()'; "
        f"aktueller Sprint: 'project = {PROJECT} AND sprint in openSprints()'. "
        "Rufe beim Zählen bis zu 50 Tickets ab (limit 50) und zähle die Ergebnisse selbst, "  # noqa: E501
        "denn die Gesamtzahl wird von Jira nicht geliefert. "
        "Findest du keine Treffer, sag das klar und nenne die verwendete Abfrage."
    ),
)
