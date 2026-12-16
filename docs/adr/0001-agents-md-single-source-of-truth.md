# 0001: AGENTS.md is the single instruction source for AI tools

- Date: 2026-12-02
- Status: Accepted

## Context

The team uses several AI coding agents: Claude Code, T3 Code (which drives Claude Code) and
Antigravity. Each tool can read its own instruction files (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`).
Instructions that exist in more than one place drift apart, and nobody knows which copy is right.

## Decision

- The root `AGENTS.md` plus one `AGENTS.md` per service (`agent/`, `backend/`, `frontend/`) is the
  single instruction source for all AI tools.
- There is no `CLAUDE.md`, `CLAUDE.local.md` or `GEMINI.md` anywhere in the repo. Claude Code reads
  `AGENTS.md` only if no `CLAUDE.md` exists in the working directory or above it.
- Claude Code reads AGENTS.md directly from 2.1.277; before 2.1.281 some sessions could not load it.
  The team minimum is **2.1.283**, because `/doctor prompt-audit` (sprint audit) needs it.
- Rules that must hold in every tool (security, "Ask first", level-3 files, "Never") live in the
  root file. Service files hold only local details, because Antigravity does not load them when the
  repo root is opened.

## Alternatives considered

- **A central `specs/modules/` folder:** a third place that drifts.
- **OpenSpec with living specs:** not adopted. OpenSpec has no Jira integration, so our gaps
  (ticket size, parent tickets) would stay. Our levels would need custom schemas, so we would still
  maintain our own process plus an external CLI. Living specs would drift because level-1 fixes
  bypass them. We adopted its ideas instead: a change folder with a task list, the separation of
  "why" (Jira) and "how" (change spec, see the amendment below), and archiving; AGALL-121 also adapted its
  explore and propose workflows as `/explore` and `/ticket`. Revisit if the agent's behaviour grows complex.
  Full reasoning (German): Confluence "Coding-Workflow-Architektur – smile" <!-- TODO: link -->
- **A `CLAUDE.md` that imports `@AGENTS.md`:** a second file per folder that only one tool reads;
  Antigravity would need a `GEMINI.md` as well.

## Consequences

- Every tool sees the same rules; a rule changes in one place.
- Text rules are not enforced by themselves. Hard guarantees come from CI and branch protection,
  which apply whichever tool wrote the code; `.claude/settings.json` is an extra safety net for
  Claude Code only.
- A CI guard job fails if `CLAUDE.md`, `CLAUDE.local.md` or `GEMINI.md` appears (added in
  AGALL-82, phase 4).
- The root file must stay short (under 200 lines), so every new rule has to earn its place.

## Amendment 2026-12-10 (AGALL-121): "how" in the ticket for levels 1 and 2

Before, the "why" lived in Jira and the "how" in the change spec. Levels 1 and 2 have no change spec, so what
an agent learned while exploring an idea and writing the ticket was lost and the next agent read it all again.

- Jira tickets now have two parts (templates: `.claude/skills/ticket/SKILL.md`). Part 1 is the "why" for
  everyone. Part 2, „Details für die Umsetzung“, holds acceptance criteria and, for levels 1 and 2, the "how"
  (approach, rejected options, affected code, assumptions, risks) as a one-off change record.
- Level 3 keeps the "how" in the change spec. Part 2 holds only acceptance criteria, rejected options, the
  spec link and at most 8 short hints for the spec, which are not maintained once the spec exists.
- Part 2 is not maintained after the ticket is done. Code and contract tests stay the technical truth, as before.
- New tickets only; old tickets keep their format unless someone asks to convert one.

---

- [x] Does this decision change the architecture overview (C4) in Confluence? No; it concerns the
      development workflow, not the running system.
