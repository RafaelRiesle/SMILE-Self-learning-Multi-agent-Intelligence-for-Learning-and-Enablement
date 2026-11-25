from dataclasses import dataclass, field
from datetime import date


@dataclass
class AgentDeps:
    user_name: str = "Enwickler"
    today: date = field(default_factory=date.today)
