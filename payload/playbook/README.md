# @warnyin/sdlc playbook

One task = one branch = one pull request:

```
plan (you say go) → branch → build + tests + PR → review, up to 3 rounds → report (you merge)
```

| Command | What it does | Playbook |
|---|---|---|
| `/sdlc:new <task>` | the whole flow, for every task | `new.md` |
| `/sdlc:rea <target> <question>` | how a built app, site or binary works, through REA | `rea.md` |
| `/sdlc:init` | interview once, write constitution and harness | `init.md` |
| `/sdlc:steer` | change the rules the agent loads | `steer.md` |
| `/sdlc:update` | act on the update notice | `update.md` |
| `/sdlc:feedback` | report a problem in the framework | `feedback.md` |

A tool without these commands runs a playbook when asked: "follow `sdlc/.playbook/new.md` for <task>".

Living specs are in `sdlc/specs/<capability>/spec.md`: observable behavior only, edited in the PR
that changes it. `npx @warnyin/sdlc validate` checks the rules, spec size and line caps.
