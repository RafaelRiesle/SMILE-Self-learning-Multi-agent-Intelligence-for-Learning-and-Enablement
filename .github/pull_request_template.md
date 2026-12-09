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

<!-- Paste the result of the independent reviewer sub-agent (`.claude/agents/code-reviewer.md`, fresh context:
diff, ticket and AGENTS.md only). `/code-review` run inline in the author's session does not count.
Required for every level. See root AGENTS.md, "Done means", point 6. -->
Ran independently: yes, `code-reviewer` sub-agent on commit `<sha>`

## Second approval needed?

No / Yes <!-- Level 3 and release PRs dev → main: yes, a second person approves before merge.
Levels 1 and 2: no, the author merges into dev once checks are green. See root AGENTS.md, "Done means". -->

## Level 3 only: change spec

<!-- Link to changes/AGALL-<n>-<topic>.md. Move it to changes/archive/ before merge. -->

## Level 2 over several sessions: plan

<!-- The approved plan as a checklist; tick items off as they are done. -->
- [ ] …
