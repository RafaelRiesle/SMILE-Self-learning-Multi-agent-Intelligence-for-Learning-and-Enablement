from pydantic_ai import Agent

agent = Agent(
    "deepseek:deepseek-chat",
    instructions="Antworte auf Deutsch in höchstens zwei Sätzen.",
)

result = agent.run_sync(
    "Was ist ein Sprint in Scrum?",
    model_settings={"max_tokens": 150, "temperature": 0.3},
)

print(result.output)
print(result.usage())
