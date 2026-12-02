#!/usr/bin/env bash
# Claude Code Stop hook: fast lint and type checks for the services this branch changed.
# Changed means: committed since the merge base with origin/dev, plus uncommitted and untracked files.
# Runs ruff check and ty check (agent/, backend/) and npm run lint (frontend/). No tests, DB, Docker
# or network; the full checks are make check-* and CI.
# Exit 2 with the output on stderr if a check fails (Claude Code then keeps working), 0 otherwise.
# A missing tool or dependency prints a hint on stderr and never blocks.
# Tests: bash scripts/tests/test-agent-quick-check.sh

set -u

cd "$(dirname "$0")/.." || exit 0

input=$(cat 2>/dev/null || true)
# Claude already got the errors once in this stop sequence: let it stop instead of looping.
if printf '%s' "$input" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
	exit 0
fi

base=$(git merge-base HEAD origin/dev 2>/dev/null) || base=HEAD
changed=$(
	git diff --name-only "$base" -- 2>/dev/null
	git ls-files --others --exclude-standard 2>/dev/null
)

report=''

# Print a one-line note on stderr; it never blocks.
hint() { printf 'quick check: %s\n' "$1" >&2; }

# Record a failed check with the last lines of its output.
fail() { report+="== $1"$'\n'"$(printf '%s\n' "$2" | tail -n 60)"$'\n'; }

# Return success if a file under the given top-level folder changed.
changed_in() { printf '%s\n' "$changed" | grep -q "^$1/"; }

# Run ruff check and ty check in one Python service.
check_python() {
	local service=$1 out
	command -v uv >/dev/null 2>&1 || {
		hint "$service: uv not found, checks skipped (run make doctor)"
		return
	}
	[ -d "$service/.venv" ] || {
		hint "$service: no .venv, checks skipped (run make setup)"
		return
	}
	out=$(cd "$service" && uv run --no-sync ruff check . 2>&1) || fail "$service: uv run ruff check ." "$out"
	out=$(cd "$service" && uv run --no-sync ty check 2>&1) || fail "$service: uv run ty check" "$out"
}

# Make npm available: hooks run in a non-interactive shell where nvm is usually not loaded.
load_node() {
	command -v npm >/dev/null 2>&1 && return 0
	local nvm_sh=${NVM_DIR:-$HOME/.nvm}/nvm.sh
	[ -s "$nvm_sh" ] || return 1
	# nvm.sh reads unset variables, so relax nounset while it runs; nvm use reads .nvmrc in the repo root.
	set +u
	# shellcheck disable=SC1090
	. "$nvm_sh" --no-use >/dev/null 2>&1 && nvm use >/dev/null 2>&1
	local status=$?
	set -u
	[ "$status" -eq 0 ] && command -v npm >/dev/null 2>&1
}

# Run the frontend linter (oxlint).
check_frontend() {
	local out
	load_node || {
		hint 'frontend: node/npm not found (also not via ~/.nvm and .nvmrc), lint skipped (run make doctor)'
		return
	}
	[ -x frontend/node_modules/.bin/oxlint ] || {
		hint 'frontend: node_modules missing, lint skipped (run make setup)'
		return
	}
	out=$(cd frontend && npm run --silent lint 2>&1) || fail 'frontend: npm run lint' "$out"
}

changed_in agent && check_python agent
changed_in backend && check_python backend
changed_in frontend && check_frontend

if [ -n "$report" ]; then
	printf 'Quick check failed. Fix this before you finish (full checks: make check-<service>):\n%s' "$report" >&2
	exit 2
fi
exit 0
