#!/usr/bin/env bash
# Claude Code PostToolUse hook (Edit|Write): run ruff format on a Python file the agent just changed
# in agent/ or backend/. Reads the hook JSON from stdin.
# Always exits 0 and prints nothing: formatting is a convenience, and the Stop hook
# (scripts/agent-quick-check.sh) reports remaining problems. No network (uv --no-sync).

set -u

cd "$(dirname "$0")/.." || exit 0
root=$(pwd -P)

command -v python3 >/dev/null 2>&1 || exit 0
command -v uv >/dev/null 2>&1 || exit 0

file=$(python3 -c 'import json, sys; print(json.load(sys.stdin).get("tool_input", {}).get("file_path", ""))' 2>/dev/null) ||
	exit 0
case "$file" in
*.py) ;;
*) exit 0 ;;
esac
case "$file" in
/*) ;;
*) file="$root/$file" ;;
esac
[ -f "$file" ] || exit 0

# Resolve symlinks (e.g. /tmp vs /private/tmp on macOS) before comparing with the repo root.
dir=$(cd "$(dirname "$file")" 2>/dev/null && pwd -P) || exit 0
# The file may live in another checkout of smile (e.g. a git worktree); use that checkout's layout.
top=$(cd "$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)" 2>/dev/null && pwd -P) || exit 0
case "$dir/" in
"$top"/agent/*) service=agent ;;
"$top"/backend/*) service=backend ;;
*) exit 0 ;;
esac
# Prefer that checkout's environment; a fresh worktree has none, so fall back to this checkout's.
if [ -d "$top/$service/.venv" ]; then
	run_dir="$top/$service"
elif [ -d "$root/$service/.venv" ]; then
	run_dir="$root/$service"
else
	exit 0
fi

# ruff finds the settings from the file's own pyproject.toml, wherever it runs.
(cd "$run_dir" && uv run --no-sync ruff format --quiet "$dir/$(basename "$file")") >/dev/null 2>&1
exit 0
