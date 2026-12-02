#!/usr/bin/env bash
# Check that this machine has every tool smile needs; called by `make doctor`.
# Prints one line per check and a one-line fix for each problem. Never prints .env values.
# Exit code 1 if a required tool is missing, 0 otherwise (warnings do not fail).

set -u

cd "$(dirname "$0")/.." || exit 1

MIN_CLAUDE_VERSION='2.1.283'
failures=0

ok() { printf '  ok    %s\n' "$1"; }
fail() {
	printf '  FAIL  %s\n        fix: %s\n' "$1" "$2"
	failures=$((failures + 1))
}
warn() { printf '  warn  %s\n        fix: %s\n' "$1" "$2"; }

# Return success if version $1 is lower than version $2 (dotted numbers only).
version_lt() {
	local IFS=.
	local -a a=($1) b=($2)
	local i
	for i in 0 1 2; do
		local x=${a[i]:-0} y=${b[i]:-0}
		# Keep only leading digits, so suffixes like 300-beta do not break the arithmetic.
		x=${x%%[^0-9]*} y=${y%%[^0-9]*}
		x=${x:-0} y=${y:-0}
		if ((x < y)); then return 0; fi
		if ((x > y)); then return 1; fi
	done
	return 1
}

# Check that a command exists; print the fix hint if it does not.
require() {
	local cmd=$1 hint=$2
	if command -v "$cmd" >/dev/null 2>&1; then
		ok "$cmd ($(command -v "$cmd"))"
	else
		fail "$cmd not found" "$hint"
	fi
}

echo 'smile doctor: checking this machine (macOS, Linux or WSL 2)'

require git 'install Git: https://git-scm.com/downloads (macOS: xcode-select --install)'
require make 'install make (macOS: xcode-select --install; Ubuntu/WSL 2: sudo apt install make)'
require uv 'install uv: https://docs.astral.sh/uv/getting-started/installation/'

wanted_node=$(tr -d '[:space:]' <.nvmrc 2>/dev/null)
if command -v node >/dev/null 2>&1; then
	node_major=$(node -p 'process.versions.node.split(".")[0]')
	if [ "$node_major" = "$wanted_node" ]; then
		ok "node $(node --version) (.nvmrc: $wanted_node)"
	else
		fail "node $(node --version) does not match .nvmrc ($wanted_node)" \
			"nvm install && nvm use (reads .nvmrc): https://github.com/nvm-sh/nvm"
	fi
else
	fail 'node not found' "install Node.js $wanted_node, e.g. nvm install (reads .nvmrc): https://github.com/nvm-sh/nvm"
fi
require npm 'npm comes with Node.js; reinstall Node.js (see node above)'

if command -v docker >/dev/null 2>&1; then
	ok "docker ($(command -v docker))"
	if docker info >/dev/null 2>&1; then
		ok 'docker daemon is running'
	else
		fail 'docker daemon is not running' 'start Docker Desktop (WSL 2: enable WSL integration in its settings)'
	fi
else
	fail 'docker not found' 'install Docker Desktop: https://docs.docker.com/get-started/get-docker/ (WSL 2: enable WSL integration)'
fi

# Values that docker compose needs to start even the db alone; only checked for being non-empty, never printed.
if [ -f .env ]; then
	ok '.env exists'
	for name in POSTGRES_PASSWORD AGENT_TOKEN; do
		if [ -n "$(bash scripts/env-value.sh "$name")" ]; then
			ok "$name is set in .env"
		else
			fail "$name is empty in .env" "set a value in .env (any random string works locally)"
		fi
	done
	url_unsafe='[^A-Za-z0-9._~-]'
	if [[ $(bash scripts/env-value.sh POSTGRES_PASSWORD) =~ $url_unsafe ]]; then
		warn 'POSTGRES_PASSWORD contains characters that break the test database URL (e.g. @ / : # ? or spaces)' \
			'use only letters, digits and . _ ~ - locally, or set SMILE_TEST_DATABASE_URL with the password percent-encoded'
	fi
else
	warn '.env missing' 'make setup (copies .env.template), then fill in POSTGRES_PASSWORD and AGENT_TOKEN'
fi

if command -v claude >/dev/null 2>&1; then
	claude_version=$(claude --version 2>/dev/null | awk '{print $1}')
	if [ -n "$claude_version" ] && ! version_lt "$claude_version" "$MIN_CLAUDE_VERSION"; then
		ok "claude $claude_version (team minimum $MIN_CLAUDE_VERSION)"
	else
		warn "claude ${claude_version:-unknown} is below the team minimum $MIN_CLAUDE_VERSION" 'claude update'
	fi
else
	warn 'claude not found (optional, only for Claude Code users)' 'https://code.claude.com/docs/en/setup'
fi

if [ "$failures" -gt 0 ]; then
	echo "smile doctor: $failures problem(s) found; fix them and run make doctor again."
	exit 1
fi
echo 'smile doctor: all required tools found. Next: make setup'
