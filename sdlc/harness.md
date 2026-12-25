# Harness — @warnyin/sdlc
<!-- cap:60 · Written by /sdlc:init, reviewed like code. Facts of this project only; doctrine lives in sdlc/.playbook/. -->

## Commands
- test command: `npm test`. Its own exit code decides a pass; grepped or piped output does not. That
  holds on Windows and on the WSL/Linux copy alike.
- single test command: `node --test {files}`
- other checks: `node bin/cli.mjs validate --strict`

## Tools
| Tool/MCP | Scope | Notes |
|---|---|---|
| node bin/cli.mjs | temp dirs | exercise the CLI under development |

- Tests are black-box: they spawn the real CLI into `mkdtemp` dirs. Never write outside them.

## Risk areas (named in the plan, checked first in review)
- installer ownership, prune and the shipped-hashes ledger: a mistake deletes files in other people's repos
- hook guards, symlink handling and `.claude/settings.json` merges
- the release workflow: a pushed tag publishes
