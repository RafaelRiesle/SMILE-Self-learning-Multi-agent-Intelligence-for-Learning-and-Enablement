---
name: finish
description: Bring a finished ticket branch into dev - check the review proof, ask once, then checks, commit, push, PR, CI, merge, delete the branch and set the Jira ticket to Fertig.
disable-model-invocation: true
argument-hint: "[AGALL-<n>]"
---

# /finish

Take the current ticket branch to its base branch. **One confirmation** covers everything from the checks to the
Jira status. `/finish` points to review and second approval depending on the level, but never blocks on them;
GitHub's rulesets are the hard limit (root `AGENTS.md`, „Github“).

Talk German with informal "du". The user may rarely code: explain technical terms in plain words.
Commits, PR text and everything in the repo stay English (root `AGENTS.md`, „Language“).

Input: `$ARGUMENTS` – a ticket key, else the key from the branch name `AGALL-<n>-<topic>`. On `dev`, `main` or
`feature/*` itself: stop, `/finish` only runs on a ticket branch.

Never use `--force`, `--admin` or anything that bypasses a ruleset or failing check. Never read or print `.env`.

## 1. Collect the state (read-only)

- Ticket: `getJiraIssue` (title, „Stufe“, „Ziel-Branch“, acceptance criteria).
- PR, if one exists: `gh pr view --json number,url,body,isDraft,baseRefName,headRefOid`.
- Base: the PR's base, else the ticket's „Ziel-Branch“, else `dev`. `git fetch origin`.
- Diff: `git status --short`, `git log origin/<base>..HEAD --oneline`, `git diff origin/<base>...HEAD --stat`.
- **Level:** the highest of the ticket's „Stufe“; 3 if `changes/AGALL-<n>-*.md` exists in `changes/` or
  `changes/archive/`; 3 if the diff touches a level-3 file (root `AGENTS.md`, „Ticket levels“).
- **Level 3:** the spec must be in `changes/archive/`. If it is still in `changes/`, stop: „Die Change Spec muss vor
  dem Review archiviert werden. Mach das in `/work` (letzter Schritt) und starte `/finish` dann neu.“
- **Ground rules touched:** any changed path named `AGENTS.md` or under `.claude/`.

## 2. Review proof (levels 2 and 3)

Level 1: the review is optional; skip to step 3.

The proof is the line `Reviewed commit: \`<sha>\` · Model: …` in the PR section "AI review result", plus the result
block below it. It is valid only if:

- the section is filled (not the template comment alone), and
- the working tree is clean, and the reviewed commit equals local `HEAD` (`git rev-parse HEAD`; a short sha matches as
  a prefix).

Uncommitted changes: say that they need a commit before any review, and offer to commit them now (Conventional
Commits). Then the proof is stale.

**Missing or stale proof** (no PR, empty section, other commit): stop and request a review:

„Für Stufe <n> fehlt ein Review des aktuellen Stands (`<HEAD sha>`; geprüft war: `<sha>` | nichts). Soll ich den
`code-reviewer` jetzt starten? Modell: wie diese Session, oder sag z. B. ‚mit Sonnet‘. Für GPT oder Gemini: Prompt
aus `.claude/agents/code-reviewer.md` in einer neuen Session des anderen Tools, Ergebnis mit Commit und Modell in
den PR.“

Start it **only after a yes**. Then:

1. Push the branch: `git push -u origin HEAD`.
2. No PR yet: create a **draft** from `.github/pull_request_template.md`, filled as in step 5,
   `gh pr create --draft --base <base> --title '<type>: <summary> (AGALL-<n>)' --body-file <file>`
   (temporary file in the scratchpad or `$TMPDIR`, never in the repo).
3. Start the sub-agent `code-reviewer` with only „AGALL-<n>, Basis `<base>`“, with the chosen model if one was
   named. Never add what the change is meant to do.
4. Write its result block unchanged into the PR section "AI review result" (`gh pr edit <n> --body-file <file>`),
   and fill the line above it from the block's header: `Reviewed commit`, `Model`, `Ran independently: yes`.
5. Show the verdict and the findings.

**Important findings** (in a new or an existing proof): stop. „Behebe die Punkte (z. B. mit `/work`), committe und
starte `/finish` neu; dann ist ein neues Review fällig.“ Only `nit` and `pre_existing`: continue, list them in the
summary.

## 3. Summary and the one confirmation

Show, in this order:

```
## Bereit zum Abschluss: AGALL-<n> – <Titel>
Stufe <n> · <branch> → <base> · <k> Commits · <Dateien> Dateien
Review: <Ready to merge, Commit, Modell | optional, nicht gelaufen | …>
Offen: <nicht abgehakte Spec- oder Plan-Punkte | nichts>
```

- **Level hint:** level 1 none. Level 2: „Schau dir vor dem Merge den Diff und das Review an.“ Level 3:
  „**Stufe 3: Bitte lass jetzt die zweite Person den PR prüfen** (Vier-Augen-Prinzip). Ich frage vor dem Merge, wer
  geprüft hat.“
- **Ground-rule hint** if ground rules are touched (same block as in `/work`, step 6, filled from the diff): what was
  before, what is new, in plain words; ask to discuss it in the team and have the second person check it.
- Open items or warnings (e.g. a rule or contract changed but no `AGENTS.md` did, root `AGENTS.md`, „Done means“ 2):
  inform, do not block.

Then ask **once**: „Soll ich jetzt Checks laufen lassen, committen, pushen, den PR fertig machen, nach grüner CI in
`<base>` mergen, den Branch löschen und AGALL-<n> auf ‚Fertig‘ setzen?“

No clear yes: stop. After the yes, ask nothing more, except „Wer hat geprüft?“ on level 3 (step 6) and real errors.
Claude Code itself may still ask for permission as set in `.claude/settings.json` and your local settings.

## 4. Checks and commit

- Checks for the changed areas (as in `/work`, step 8). Any failure: stop, show the failing output, merge nothing.
- Level 1: commit remaining changes (Conventional Commits). Levels 2/3 have a clean tree after step 2.
- `git push -u origin HEAD`.

## 5. PR

Create the PR, or update its body if it exists, from `.github/pull_request_template.md`. Fill every section in plain
English for teammates who rarely code (root `AGENTS.md`, „Done means“ 4):

- Ticket key and level; what changed; how to try it; what to focus on.
- Changed expected values in tests (which and why) or „No“; docs affected; checks run (targets and result).
- "AI review result": keep the existing proof; level 1 without review: „Not run (optional for level 1).“
- „Changes ground rules (AGENTS.md / .claude/)?“: „No“, or the ground-rule hint from step 3.
- Level 3: link to the archived spec; "Checked by" stays open until step 6.

Draft PR: `gh pr ready <n>`.

## 6. CI, second check, merge

- Wait for CI: `gh pr checks <n> --watch --fail-fast` (in T3 Code its PR watch tools). On a failure: stop, name the
  failing job, show the cause (`gh run view <run-id> --log-failed`, last lines), merge nothing.
- **Level 3:** ask „Wer hat geprüft? (Name, oder ‚niemand, weil …‘)“. Write the answer into "Checked by" in the PR.
  Then merge anyway; this is a request, not a lock.
- `gh pr merge <n> --merge --delete-branch`.
- Check the remote branch is gone: `git ls-remote --heads origin <branch>` must print nothing. If it is still there,
  delete it (`git push origin --delete <branch>`) and check again.

## 7. Jira

Set the ticket to „Fertig“ with `transitionJiraIssue` (pick the transition whose target status is „Fertig“). Change
nothing else in Jira. If it fails, say so; the merge stays.

## 8. Report

```
## Erledigt: AGALL-<n>
PR <url> gemerged in <base> · Branch gelöscht · Jira: Fertig
Review: <Commit, Modell | nicht gelaufen> · Geprüft von: <Name | –>
```

Mention follow-ups from the PR (e.g. „Set in Coolify: …“, „Confluence aktualisieren …“).
