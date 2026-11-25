from pydantic_ai import Agent, RunContext
from pydantic_ai.mcp import MCPToolset

from smile.agents.base import BaseAgent
from smile.deps import AgentDeps
from smile.prompts import load_prompt
from smile.tools.time_tools import time_toolset


class SmileAgent(BaseAgent[str]):
    name = "smile"

    def _build(self) -> Agent[AgentDeps, str]:
        s = self.settings

        agent = Agent(
            s.llm_model,
            deps_type=AgentDeps,
            output_type=str,
            instructions=load_prompt(
                "smile",
                jira_project_key=s.jira_project_key,
                jira_board_id=s.jira_board_id,
            ),
            toolsets=[MCPToolset(s.mcp_jira_url), time_toolset],
        )

        @agent.instructions
        def user_context(ctx: RunContext[AgentDeps]) -> str:
            return (
                f"Der Nutzer heißt {ctx.deps.user_name}. "
                f"Heute ist der {ctx.deps.today:%d.%m.%Y}."
            )

        return agent
