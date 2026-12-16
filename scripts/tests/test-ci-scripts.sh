#!/usr/bin/env bash
# Fixture tests for scripts/ci-guard.sh and scripts/ci-changed-services.sh (CI jobs guard and changes).
# Each test builds a throwaway git repo; no network, no Docker.
# Run: bash scripts/tests/test-ci-scripts.sh

set -u

# Fixture repos must never touch the real repo (e.g. when run from a git hook) or depend on the user's git config.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_COMMON_DIR

scripts="$(cd "$(dirname "$0")/.." && pwd -P)"
guard="$scripts/ci-guard.sh"
changes="$scripts/ci-changed-services.sh"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

passed=0
failed=0

git_in() {
	git -C "$1" -c user.name=t -c user.email=t@example.invalid -c commit.gpgsign=false -c core.hooksPath=/dev/null \
		"${@:2}"
}

# Create a fixture repo with one commit that touches agent/, backend/, frontend/ and docs/. Prints its path.
make_repo() {
	local dir="$work/$1"
	mkdir -p "$dir/agent" "$dir/backend" "$dir/frontend" "$dir/docs"
	for f in agent/a.py backend/b.py frontend/c.js docs/d.md README.md; do echo x >"$dir/$f"; done
	git_in "$dir" init -q -b main .
	git_in "$dir" add -A
	git_in "$dir" commit -qm init
	echo "$dir"
}

# Commit the given files (created with dummy content) on top of the current commit.
commit_files() {
	local dir=$1
	shift
	for f in "$@"; do
		mkdir -p "$(dirname "$dir/$f")"
		echo changed >>"$dir/$f"
	done
	git_in "$dir" add -f -- "$@"
	git_in "$dir" commit -qm change
}

# Run a script inside a repo. Sets $code, $out and $err.
run_in() {
	local dir=$1
	shift
	out=$(cd "$dir" && bash "$@" 2>"$work/stderr")
	code=$?
	err=$(cat "$work/stderr")
}

check() {
	local name=$1 ok=$2 detail=$3
	if [ "$ok" = yes ]; then
		printf 'ok    %s\n' "$name"
		passed=$((passed + 1))
	else
		printf 'FAIL  %s\n      %s\n      exit %s, stdout:\n%s\n      stderr:\n%s\n' "$name" "$detail" "$code" "$out" "$err"
		failed=$((failed + 1))
	fi
}

# Expect exit code $2 and, if given, a stderr substring $3.
expect_exit() {
	local name=$1 want_code=$2 want_err=${3:-}
	if [ "$code" -eq "$want_code" ] && { [ -z "$want_err" ] || [[ $err == *"$want_err"* ]]; }; then
		check "$name" yes ''
	else
		check "$name" no "want exit $want_code and stderr containing \"$want_err\""
	fi
}

# Expect exit 0 and exactly the given output lines (agent backend frontend hooks).
expect_outputs() {
	local name=$1 want
	want=$(printf 'agent=%s\nbackend=%s\nfrontend=%s\nhooks=%s' "$2" "$3" "$4" "$5")
	if [ "$code" -eq 0 ] && [ "$out" = "$want" ]; then
		check "$name" yes ''
	else
		check "$name" no "want exit 0 and stdout:
$want"
	fi
}

# --- guard

repo=$(make_repo guard_clean)
run_in "$repo" "$guard"
expect_exit 'test_guard_clean_repo_exits_0' 0

repo=$(make_repo guard_root)
commit_files "$repo" CLAUDE.md
run_in "$repo" "$guard"
expect_exit 'test_guard_claude_md_in_root_exits_1' 1 'CLAUDE.md'

repo=$(make_repo guard_nested_local)
commit_files "$repo" backend/CLAUDE.local.md
run_in "$repo" "$guard"
expect_exit 'test_guard_nested_claude_local_md_exits_1' 1 'backend/CLAUDE.local.md'

repo=$(make_repo guard_gemini)
commit_files "$repo" frontend/src/GEMINI.md
run_in "$repo" "$guard"
expect_exit 'test_guard_gemini_md_exits_1' 1 'frontend/src/GEMINI.md'

repo=$(make_repo guard_lowercase)
commit_files "$repo" agent/claude.md
run_in "$repo" "$guard"
expect_exit 'test_guard_lowercase_claude_md_exits_1' 1 'agent/claude.md'

# git quotes unusual paths ("docs/\303\274/CLAUDE.md"); the guard must still find them.
repo=$(make_repo guard_unicode_folder)
commit_files "$repo" 'docs/über uns/CLAUDE.md'
run_in "$repo" "$guard"
expect_exit 'test_guard_claude_md_in_unicode_folder_exits_1' 1 'docs/über uns/CLAUDE.md'

repo=$(make_repo guard_untracked)
mkdir -p "$repo/agent/.venv/lib"
echo x >"$repo/agent/.venv/lib/CLAUDE.md"
echo x >"$repo/CLAUDE.md"
printf '.venv/\n' >"$repo/agent/.gitignore"
run_in "$repo" "$guard"
expect_exit 'test_guard_untracked_and_ignored_files_exit_0' 0

# Fail closed: outside a git repo the guard cannot list files and must not pass.
mkdir -p "$work/not_a_repo"
run_in "$work/not_a_repo" "$guard"
expect_exit 'test_guard_outside_repo_exits_1' 1 'git ls-files failed'

repo=$(make_repo guard_similar_name)
commit_files "$repo" docs/NOT-CLAUDE.md docs/CLAUDE.md.bak
run_in "$repo" "$guard"
expect_exit 'test_guard_similar_file_names_exit_0' 0

# --- changes

repo=$(make_repo changes_agent)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" agent/a.py
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_agent_only_marks_agent' true false false false

repo=$(make_repo changes_backend)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" backend/b.py
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_backend_only_marks_backend' false true false false

repo=$(make_repo changes_frontend)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" frontend/c.js
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_frontend_only_marks_frontend' false false true false

repo=$(make_repo changes_nvmrc)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" .nvmrc
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_nvmrc_marks_frontend' false false true false

# The generated API contract is validated by the frontend's mock API spec, so it turns on frontend too.
repo=$(make_repo changes_openapi)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" backend/openapi.json
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_openapi_json_marks_backend_and_frontend' false true true false

repo=$(make_repo changes_two)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" agent/a.py frontend/c.js
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_two_services_marks_both' true false true false

for shared in Makefile scripts/doctor.sh scripts/tests/test-x.sh .github/workflows/ci.yml; do
	repo=$(make_repo "changes_shared_${shared//[\/.]/_}")
	base=$(git -C "$repo" rev-parse HEAD)
	commit_files "$repo" "$shared"
	run_in "$repo" "$changes" "$base" HEAD
	expect_outputs "test_changes_shared_file_${shared}_marks_all" true true true true
done

repo=$(make_repo changes_docs)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" docs/d.md README.md
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_docs_only_marks_none' false false false false

# Tool config outside scripts/ (.claude/, .github/ templates) is not checked by any job.
repo=$(make_repo changes_tool_config)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" .claude/settings.json .github/pull_request_template.md
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_tool_config_marks_none' false false false false

# Base branch moved on after the PR branched off: only the PR's own changes count (merge-base diff).
repo=$(make_repo changes_merge_base)
git_in "$repo" switch -qc pr
commit_files "$repo" agent/a.py
head=$(git -C "$repo" rev-parse HEAD)
git_in "$repo" switch -q main
commit_files "$repo" backend/b.py
run_in "$repo" "$changes" "$(git -C "$repo" rev-parse HEAD)" "$head"
expect_outputs 'test_changes_ignores_newer_base_commits' true false false false

# Moving a file out of a service changes that service too, so the old path must count.
repo=$(make_repo changes_rename)
base=$(git -C "$repo" rev-parse HEAD)
git_in "$repo" mv agent/a.py docs/a.py
git_in "$repo" commit -qm move
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_file_moved_out_of_service_marks_service' true false false false

# git quotes unusual paths ("agent/\303\274bung.py"); they must still match their service.
repo=$(make_repo changes_unicode)
base=$(git -C "$repo" rev-parse HEAD)
commit_files "$repo" 'agent/übung mit leerzeichen.py'
run_in "$repo" "$changes" "$base" HEAD
expect_outputs 'test_changes_unicode_path_marks_service' true false false false

repo=$(make_repo changes_unknown_base)
run_in "$repo" "$changes" 0000000000000000000000000000000000000000 HEAD
expect_outputs 'test_changes_unknown_base_marks_all' true true true true
expect_exit 'test_changes_unknown_base_warns' 0 'running all checks'

repo=$(make_repo changes_no_args)
run_in "$repo" "$changes"
expect_outputs 'test_changes_missing_shas_marks_all' true true true true

printf '\n%s passed, %s failed\n' "$passed" "$failed"
[ "$failed" -eq 0 ]
