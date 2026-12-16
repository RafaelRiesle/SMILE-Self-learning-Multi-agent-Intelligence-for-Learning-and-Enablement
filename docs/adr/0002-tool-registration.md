# 0002: Where agent tools are registered

- Date: 2026-12-02
- Status: Accepted

## Context

`BaseAgent` (`agent/agent_service/agents/base.py`) offers two places to give an agent tools:
once in `_build(model)` via `Agent(..., toolsets=[...])`, or per request via
`ask(..., toolsets=...)`. `agent/AGENTS.md` left open which one a new tool should use. The agent
service is stateless: it must not keep user state in instance attributes.

## Decision

- **Static tools without user context** (e.g. `CalendarTools`) are registered once in `_build`.
- **Tools that depend on the user or their enabled services** are passed per request via
  `ask(toolsets=...)`, like the MCP toolsets from `mcp_registry.py`.

## Alternatives considered

- **Everything in `_build`, filtered per request:** the agent would need to know the current user,
  which breaks the stateless rule.
- **Everything per request:** static tools would be rebuilt on every call, and every caller would
  have to remember to pass them.

## Consequences

- Agents stay stateless; which user data a run can reach is visible at the call site.
- Static tools are tested on the agent (e.g. with `TestModel`); per-user tools are tested through
  `ask(toolsets=...)`.

---

- [x] Does this decision change the architecture overview (C4) in Confluence? No; it is internal
      to the agent service.
