from datetime import datetime
from zoneinfo import ZoneInfo

from pydantic_ai.toolsets import FunctionToolset

time_toolset = FunctionToolset()


@time_toolset.tool_plain
def current_time() -> str:
    """Gibt das aktuelle Datum und die Uhrzeit in Berlin zurück."""
    return datetime.now(ZoneInfo("Europe/Berlin")).strftime("%A, %d.%m.%Y %H:%M")
