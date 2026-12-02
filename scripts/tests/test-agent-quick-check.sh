#!/usr/bin/env bash
# Fixture tests for scripts/agent-quick-check.sh (Stop hook). No network, no real Node or uv needed.
# Each test builds a throwaway git repo with a fake origin/dev, a fake ~/.nvm/nvm.sh and a fake npm,
# runs the hook with a PATH that holds no real node/npm, and checks exit code and stderr.
# Run: bash scripts/tests/test-agent-quick-check.sh

set -u

script="$(cd "$(dirname "$0")/.." && pwd -P)/agent-quick-check.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

passed=0
failed=0

# Link only the tools the hook needs, so a real node/npm on this machine cannot leak into the test.
sysbin="$work/sysbin"
mkdir -p "$sysbin"
for tool in bash git cat grep sed dirname tail; do
	ln -s "$(command -v "$tool")" "$sysbin/$tool"
done

# Create a fixture repo: frontend/ with an oxlint stub, origin/dev at the first commit.
# $1: name; $2: exit code of the fake npm lint; $3: nvm mode (works | fails | none).
make_fixture() {
	local dir="$work/$1" lint_exit=$2 nvm_mode=$3
	mkdir -p "$dir/repo/scripts" "$dir/repo/frontend/node_modules/.bin" "$dir/home" "$dir/nodebin"
	cp "$script" "$dir/repo/scripts/agent-quick-check.sh"
	echo 22 >"$dir/repo/.nvmrc"
	printf 'frontend/node_modules/\n' >"$dir/repo/.gitignore"
	printf '#!/bin/sh\nexit 0\n' >"$dir/repo/frontend/node_modules/.bin/oxlint"
	chmod +x "$dir/repo/frontend/node_modules/.bin/oxlint"
	echo 'export const a = 1;' >"$dir/repo/frontend/a.js"
	printf '#!/bin/sh\necho "FAKE-LINT-RAN $*" >&2\nexit %s\n' "$lint_exit" >"$dir/nodebin/npm"
	chmod +x "$dir/nodebin/npm"
	if [ "$nvm_mode" != none ]; then
		mkdir -p "$dir/home/.nvm"
		if [ "$nvm_mode" = works ]; then
			# Like real nvm: `nvm use` reads .nvmrc in the current folder and puts node/npm on PATH.
			printf 'nvm() { [ "$1" = use ] && [ -f .nvmrc ] && PATH="%s:$PATH"; }\n' "$dir/nodebin" >"$dir/home/.nvm/nvm.sh"
		else
			printf 'nvm() { echo "N/A: version 22 is not yet installed" >&2; return 3; }\n' >"$dir/home/.nvm/nvm.sh"
		fi
	fi
	(
		cd "$dir/repo" &&
			git init -q -b main . &&
			git -c user.name=t -c user.email=t@example.invalid add -A &&
			git -c user.name=t -c user.email=t@example.invalid commit -qm init &&
			git update-ref refs/remotes/origin/dev HEAD
	)
}

# Commit a frontend change on top of origin/dev (committed work, nothing uncommitted).
commit_frontend_change() {
	(
		cd "$work/$1/repo" &&
			echo 'export const b = 2;' >frontend/b.js &&
			git -c user.name=t -c user.email=t@example.invalid add -A &&
			git -c user.name=t -c user.email=t@example.invalid commit -qm change
	)
}

# Run the hook in a fixture with a clean environment. Sets $code and $err.
run_hook() {
	local dir="$work/$1" stdin=${2:-'{"hook_event_name":"Stop","stop_hook_active":false}'}
	err=$(printf '%s' "$stdin" | env -i HOME="$dir/home" PATH="$sysbin" \
		"$sysbin/bash" "$dir/repo/scripts/agent-quick-check.sh" 2>&1 >/dev/null)
	code=$?
}

# Compare exit code and stderr with the expectation; $3 is a stderr substring ('' = no check).
expect() {
	local name=$1 want_code=$2 want_err=$3
	if [ "$code" -eq "$want_code" ] && { [ -z "$want_err" ] || [[ $err == *"$want_err"* ]]; }; then
		printf 'ok    %s\n' "$name"
		passed=$((passed + 1))
	else
		printf 'FAIL  %s\n      want exit %s and stderr containing "%s"\n      got exit %s, stderr:\n%s\n' \
			"$name" "$want_code" "$want_err" "$code" "$err"
		failed=$((failed + 1))
	fi
}

# Return success if stderr does not contain the given text.
expect_not_in_err() {
	local name=$1 text=$2
	if [[ $err != *"$text"* ]]; then
		printf 'ok    %s\n' "$name"
		passed=$((passed + 1))
	else
		printf 'FAIL  %s\n      stderr must not contain "%s", got:\n%s\n' "$name" "$text" "$err"
		failed=$((failed + 1))
	fi
}

# --- npm not on PATH, ~/.nvm/nvm.sh exists: nvm is loaded, nvm use reads .nvmrc, lint runs.
make_fixture nvm_lint_fails 1 works
commit_frontend_change nvm_lint_fails
run_hook nvm_lint_fails
expect 'test_nvm_loaded_lint_failure_blocks_with_exit_2' 2 'FAKE-LINT-RAN run --silent lint'

make_fixture nvm_lint_passes 0 works
commit_frontend_change nvm_lint_passes
run_hook nvm_lint_passes
expect 'test_nvm_loaded_lint_success_exits_0' 0 ''
expect_not_in_err 'test_nvm_loaded_lint_success_prints_no_skip_hint' 'lint skipped'

# --- npm not on PATH and no ~/.nvm: skip with hint, never block.
make_fixture no_nvm 1 none
commit_frontend_change no_nvm
run_hook no_nvm
expect 'test_no_node_and_no_nvm_skips_with_hint_exit_0' 0 'lint skipped'
expect_not_in_err 'test_no_node_and_no_nvm_does_not_run_lint' 'FAKE-LINT-RAN'

# --- ~/.nvm exists but nvm use fails (version from .nvmrc not installed): skip with hint.
make_fixture nvm_use_fails 1 fails
commit_frontend_change nvm_use_fails
run_hook nvm_use_fails
expect 'test_nvm_use_failure_skips_with_hint_exit_0' 0 'lint skipped'

# --- Changed files: nothing changed since origin/dev means no check runs.
make_fixture no_changes 1 works
run_hook no_changes
expect 'test_no_changes_since_merge_base_exits_0' 0 ''
expect_not_in_err 'test_no_changes_since_merge_base_runs_no_lint' 'FAKE-LINT-RAN'

# --- Changed files: an untracked frontend file is checked too.
make_fixture untracked 1 works
echo 'export const c = 3;' >"$work/untracked/repo/frontend/c.js"
run_hook untracked
expect 'test_untracked_frontend_file_is_checked' 2 'FAKE-LINT-RAN'

# --- No origin/dev (fork, nothing fetched): say so instead of silently skipping committed work.
make_fixture no_origin_dev 1 works
git -C "$work/no_origin_dev/repo" update-ref -d refs/remotes/origin/dev
commit_frontend_change no_origin_dev
run_hook no_origin_dev
expect 'test_missing_origin_dev_prints_hint_exit_0' 0 'origin/dev not found'

# --- Session works in another smile checkout (e.g. a git worktree): check that checkout, not this one.
make_fixture main_checkout 1 works
make_fixture other_checkout 1 works
commit_frontend_change other_checkout
run_hook main_checkout "{\"hook_event_name\":\"Stop\",\"stop_hook_active\":false,\"cwd\":\"$work/other_checkout/repo\"}"
expect 'test_session_cwd_in_other_checkout_is_checked' 2 'FAKE-LINT-RAN'

# --- Second stop in a row (stop_hook_active): never block again.
make_fixture stop_active 1 works
commit_frontend_change stop_active
run_hook stop_active '{"hook_event_name":"Stop","stop_hook_active": true}'
expect 'test_stop_hook_active_exits_0_without_checks' 0 ''

printf '\n%s passed, %s failed\n' "$passed" "$failed"
[ "$failed" -eq 0 ]
