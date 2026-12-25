# Harness — <project>
<!-- cap:60 · written by /sdlc:init; reviewed like code. Facts about this project only — the flow lives in sdlc/.playbook/. -->

## Commands
- test command: `<cmd>`. Its own exit code decides a pass; a pipe reports the last stage's exit, not the suite's.
- lint command: `<cmd>` (optional)
- sandbox notes: <where code runs, what it cannot reach>

## Tools & MCP (what the agent may call)
| Tool/MCP | Scope | Notes |
|---|---|---|
| <tool> | <what it may touch> | <when to use> |

## Risk areas (named in every plan that touches them)
- <security / payments / stored data / irreversible surface, with its paths>
