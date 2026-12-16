## Ticket

AGALL-… · Level: 1 / 2 / 3 / spike
<!-- Level rules: root AGENTS.md, "Ticket levels". A spike is an experiment that is not merged as-is. -->

## What changed?

<!-- Plain words for teammates who rarely code. What is different for users or for developers? -->

## How do I try it?

<!-- Steps a reviewer can follow, e.g. commands to run or pages to click through. -->

## What should the reviewer focus on?

<!-- The risky or uncertain parts. -->

## Changed expected values in tests?

No / Yes: <!-- which test, which value and why. Never change one just to make a test pass. -->

## Docs affected?

No / Yes, updated in … <!-- AGENTS.md, docs/adr/, changes/, README. -->

## Checks run locally?

<!-- Paste the output, or write "see CI". Checks per service: root AGENTS.md, "Commands". -->

## AI review result

<!-- Result of the independent reviewer sub-agent (`.claude/agents/code-reviewer.md`, fresh context: diff, ticket and
AGENTS.md only), pasted unchanged below the line. `/code-review` run inline in the author's session does not count.
Required for levels 2 and 3, optional for level 1 ("Not run (optional for level 1)."). /finish checks that
"Reviewed commit" equals the PR's head commit. See root AGENTS.md, "Done means", point 6. -->
Reviewed commit: `<sha>` · Model: `<model>` · Ran independently: yes / no

## Changes ground rules (AGENTS.md / .claude/)?

No / Yes <!-- Yes: what was before, what is new, in plain words. The coding flow of the team and of all AI tools may
change: discuss it in the team; the second person should check this PR. -->

## Second approval needed?

No / Yes <!-- Release PRs dev → main: yes, GitHub requires a second person's approval. Level 3 and ground-rule changes:
the second person is asked to check before merge, but it is not required. Levels 1 and 2: the author merges into dev
once checks are green. See root AGENTS.md, "Done means". -->

## Level 3 only: checked by

<!-- Name of the second person who checked this PR, or "nobody, because …". /finish asks before the merge. -->

## Level 3 only: change spec

<!-- Link to changes/AGALL-<n>-<topic>.md. Move it to changes/archive/ before merge. -->

## Level 2 over several sessions: plan

<!-- The approved plan as a checklist; tick items off as they are done. -->
- [ ] …
