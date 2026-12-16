#!/usr/bin/env bash
# CI job "changes": print which checks a PR needs, as GITHUB_OUTPUT lines (agent=, backend=, frontend=, hooks=).
# Compares the PR head with its merge base (BASE...HEAD), so newer commits on the base branch do not count.
# Shared files (Makefile, scripts/, .github/workflows/) can break any check, so they turn on all of them.
# backend/openapi.json also turns on frontend: frontend/e2e/contract.spec.js validates the mock API against it.
# Fails closed: if a commit is missing or git diff fails, all checks run.
# Usage (repo root, full history): bash scripts/ci-changed-services.sh BASE_SHA HEAD_SHA >> "$GITHUB_OUTPUT"

set -u

base=${1:-}
head=${2:-}

agent=false
backend=false
frontend=false
hooks=false

all() {
	agent=true
	backend=true
	frontend=true
	hooks=true
}

list=$(mktemp)
trap 'rm -f "$list"' EXIT

# -z: raw paths; without it git quotes unusual ones ("agent/\303\274bung.py") and the patterns miss them.
# --no-renames: a file moved out of a service lists its old path too, so that service is checked.
if [ -z "$base" ] || [ -z "$head" ]; then
	echo 'changes: base or head commit missing; running all checks.' >&2
	all
elif ! git diff --name-only --no-renames -z "$base...$head" >"$list" 2>/dev/null; then
	echo "changes: git diff $base...$head failed (commit not fetched?); running all checks." >&2
	all
else
	echo "changes: files changed since the merge base of $base and $head:" >&2
	while IFS= read -r -d '' file; do
		echo "  $file" >&2
		case $file in
		Makefile | scripts/* | .github/workflows/*) all ;;
		agent/*) agent=true ;;
		backend/openapi.json)
			backend=true
			frontend=true
			;;
		backend/*) backend=true ;;
		frontend/* | .nvmrc) frontend=true ;;
		esac
	done <"$list"
fi

printf 'agent=%s\nbackend=%s\nfrontend=%s\nhooks=%s\n' "$agent" "$backend" "$frontend" "$hooks"
