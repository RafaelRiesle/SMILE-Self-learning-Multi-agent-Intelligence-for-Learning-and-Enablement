#!/usr/bin/env bash
# CI job "guard": fail if CLAUDE.md, CLAUDE.local.md or GEMINI.md is committed anywhere in the repo.
# Claude Code would stop reading AGENTS.md (root AGENTS.md, "Never").
# Only tracked files count (git ls-files), so files in ignored folders such as agent/.venv/ never match.
# Case-insensitive on purpose: on macOS a claude.md is opened as CLAUDE.md.
# Run from the repo root: bash scripts/ci-guard.sh

set -u

list=$(mktemp)
trap 'rm -f "$list"' EXIT

# -z: raw paths; without it git quotes unusual ones ("docs/\303\274/CLAUDE.md") and the name check misses them.
# Fail closed: if git cannot list the files, the guard must not pass.
git ls-files -z >"$list" || {
	echo 'guard: git ls-files failed; run this from inside the repo.' >&2
	exit 1
}

shopt -s nocasematch
found=''
while IFS= read -r -d '' file; do
	case ${file##*/} in
	CLAUDE.md | CLAUDE.local.md | GEMINI.md) found+="  $file"$'\n' ;;
	esac
done <"$list"

if [ -n "$found" ]; then
	echo 'These files must not exist in the repo (root AGENTS.md, "Never"). Move their content to the nearest AGENTS.md and delete them:' >&2
	printf '%s' "$found" >&2
	exit 1
fi
echo 'guard: no CLAUDE.md, CLAUDE.local.md or GEMINI.md in the repo.'
