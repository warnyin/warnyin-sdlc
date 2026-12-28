# @warnyin/sdlc

**One task, one reviewed pull request, for coding agents.**

You say what you want. The agent plans it and waits for your go, builds it on a branch with tests, opens
a pull request, has an agent that did not write the code review it, fixes what is real, and hands you a
PR to merge. Living specs keep what the system does; hooks keep the rules loaded and guarded.

## Install

```bash
cd your-project
npx @warnyin/sdlc init          # interactive picker; tools already in the project are pre-selected
```

The picker is a checkbox list — arrows move, `space` toggles, typing filters, `ctrl+a` selects
everything on screen, `enter` confirms. Skip it in CI or scripts:

```bash
npx @warnyin/sdlc init --tool claude,cursor   # explicit list
npx @warnyin/sdlc init --tool all             # every supported tool
npx @warnyin/sdlc init --tool none            # sdlc/ framework only, no agent adapters
```

Then in your coding agent:

```
/sdlc:init                      # once: a short interview writes your constitution and harness
/sdlc:new Add rate limiting      # every task, from request to a reviewed PR
/sdlc:new <issue link>           # the same, from a ticket
/sdlc:new <PR link>              # carry on with an open PR: answer its comments, fix, review again
```

## How it works

`/sdlc:new` takes the same five steps whatever the size of the task:

1. **Plan**: the task, the plan, the assumptions, the open questions and the risks. It waits for your go.
2. **Branch**: a new worktree from the default branch, so your uncommitted work is never touched.
3. **Build and open the PR**: the least code that works, its test, and the spec edit, in one PR.
4. **Review**: a fresh agent posts findings on the PR; the agent fixes the real ones and answers the rest.
   At most three rounds, then it stops and asks.
5. **Report**: what was fixed, what was rejected and why, what was not checked. You merge; it never does.

It works with GitHub through [`gh`](https://cli.github.com) and with GitLab, self-managed included, through
[`glab`](https://docs.gitlab.com/cli/), where the PR is a merge request. Install the one for your host and
sign in (`gh auth login` or `glab auth login`). Without either, the same steps end in a reviewed local branch.

```
sdlc/
├── context/constitution.md   ≤30 lines, loaded in every session by a hook
├── context/steering/*.md     scoped knowledge · inclusion: always|paths|manual|agent
├── harness.md                commands, tools and risk areas of this project
└── specs/<capability>/       living specs: what the system does, edited in the same PR as the code
```

- **Managed hooks** (Claude Code): SessionStart injects ≤60 lines of context; PreToolUse locks the
  constitution (edit it through `/sdlc:steer`) and `sdlc/.state/`; PostToolUse checks line caps and points
  at the steering file for the area being edited. Other tools get the same rules as prose.

### Optional: use it with ponytail

[ponytail](https://github.com/DietrichGebert/ponytail) is a separate plugin that pushes the agent
toward the smallest change that works. You do not need it: `/sdlc:new` already asks for the least
code that works. `/sdlc:init` asks whether to install it and does so only on a yes. To add it later
to a Claude Code project, merge this into `.claude/settings.json` (`update` keeps it):

```json
{
  "extraKnownMarketplaces": {
    "ponytail": { "source": { "source": "github", "repo": "DietrichGebert/ponytail" } }
  },
  "enabledPlugins": { "ponytail@ponytail": true },
  "env": { "PONYTAIL_SUBAGENT_MATCHER": "^(?!sdlc-reviewer$)" }
}
```

These settings enable the plugin but do not install it. On each machine, run
`claude plugin marketplace add DietrichGebert/ponytail`, then
`claude plugin install ponytail@ponytail --scope project` in the project, and restart the session.
Without `claude` in the shell, type `/plugin marketplace add DietrichGebert/ponytail`, then
`/plugin install ponytail@ponytail`, in the session.
The matcher keeps ponytail's rules out of the `sdlc-reviewer` agent. When ponytail is installed, `/sdlc:new` reviews with its `ponytail-review` skill
instead. Your main session still gets its rules, so add this rule to `sdlc/context/constitution.md`:
`Minimal-code guidance SHALL NOT drop a test or a guard.`

## CLI

```
warnyin-sdlc init [--tool all|none|a,b]   scaffold + adapters + hooks (picker when omitted)
warnyin-sdlc update [--force]       refresh payload, guarded prune of stale files
                                    (--force needs a TTY, or WARNYIN_SDLC_FORCE=1)
warnyin-sdlc changelog [--since X.Y.Z]  what a newer version changes — writes nothing
warnyin-sdlc validate [--strict]    check rules, steering, harness and spec size
warnyin-sdlc version | --version    print the installed framework version
```

## Commands (in your agent)

| Command | What it does |
|---|---|
| `/sdlc:new` | one task, from request to a reviewed PR |
| `/sdlc:rea` | find out how a built app, site or binary works, through [REA](https://github.com/morluto/rea) (a separate install) |
| `/sdlc:init` | interview, then write the constitution and harness (once per project) |
| `/sdlc:steer` | change the rules the agent always or sometimes loads |
| `/sdlc:update` | see and apply a newer version |
| `/sdlc:feedback` | report a bug or idea about this framework |

Playbooks live in `sdlc/.playbook/` — behavior is defined once there; commands are thin pointers.

## Upgrading from 0.x

`npx @warnyin/sdlc@latest update` removes the old commands, agents, skills, playbooks and hooks. It keeps
your specs, your change folders, your rules and every file you edited, and tells you which of your rules
still name a removed command. Finish open changes first. [CHANGELOG.md](CHANGELOG.md) lists what went.

## Development

Zero dependencies, Node ≥ 20. `npm test` runs the black-box suite (temp dirs, real CLI spawns).
This repo uses its own framework. After cloning, run
`npm run setup:dogfood` to regenerate the installer-owned mirrors (`sdlc/.playbook/`,
`sdlc/.hooks/`, `.claude/`).

## Releasing

Pushing a plain `vX.Y.Z` tag publishes that version. `.github/workflows/release.yml` runs the CI
jobs as a gate, checks the tag names `package.json`'s version, then runs `npm publish` with
provenance through npm trusted publishing. No npm token lives in the repo or its secrets.

One-time setup, by a package owner, before the first release tag is pushed (until then the
publish step fails and nothing is released):
1. On npmjs.com, open `@warnyin/sdlc` → Settings → Trusted Publisher → GitHub Actions and enter
   organization/user `warnyin`, repository `warnyin-sdlc`, workflow filename `release.yml`,
   no environment. If asked which actions to allow, allow `npm publish`, not stage-only.
2. Optional, after the first release by tag succeeds: under Publishing access, choose
   "Require two-factor authentication and disallow tokens".
3. On GitHub, add a tag ruleset for `v*` so only maintainers can create or move release tags —
   whoever can push the tag can publish.

Each release:
1. Bump `version` in `package.json`, add the `CHANGELOG.md` entry (rename a `## Unreleased`
   heading to `## X.Y.Z (date)` — `changelog` never shows an Unreleased section), run
   `npm run shipped-hashes` (tags fetched, network for the npm-only versions, payload committed)
   so `bin/shipped-hashes.json` lists the new version — `update` reclaims untouched files from
   it; the run only adds to the ledger and can be repeated — and commit `chore(release): X.Y.Z`.
   The release job runs `shipped-hashes.mjs --check` and stops if the ledger misses this version,
   and `release-check.mjs` stops unless CHANGELOG.md's first section is `## X.Y.Z (YYYY-MM-DD)`.
2. `git tag vX.Y.Z && git push origin main vX.Y.Z`
3. Watch the `release` run in GitHub Actions, then confirm with `npm view @warnyin/sdlc version`.

A tag that disagrees with `package.json`, a pre-release tag, a tag not on `main`, or a red gate
publishes nothing. Every release becomes `latest`, so cut releases from `main` only. A published
version can never be reused: to back one out, `npm deprecate @warnyin/sdlc@X.Y.Z "<reason>"` and
release a fixed X.Y.Z+1.

MIT
