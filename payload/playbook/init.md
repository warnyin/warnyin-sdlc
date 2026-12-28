# /sdlc:init — configure the harness (run once per project)

The human approves the rules the agent then works under.

1. Read `sdlc/config.yaml`, the repo README, manifest files (package.json etc.),
   and skim the top-level structure. Do NOT deep-read the codebase.
2. Interview the user briefly (≤6 questions): what the project is, hard rules the
   agent must never break, the test and lint commands, and the risk areas
   (security, payments, stored data, anything irreversible).
2b. Claude Code only: ask whether to download, install and enable ponytail, a third-party plugin that
   pushes for smaller diffs; it is optional and sdlc works fully without it. Look at
   `ponytail@ponytail` in `.claude/settings.json` first:
   - The file is not valid JSON: leave it untouched, skip the question, install nothing and tell the human.
   - Off there or in `.claude/settings.local.json`: skip the question and run nothing, because
     installing turns it back on.
   - The `ponytail` marketplace there has another source: skip the question, install nothing and tell
     the human which source it names.
   - On there: run `claude plugin list --json`. Skip the question when it lists `ponytail@ponytail`
     with no `projectPath`, or with this project's. If the command fails, say that you could
     not check, and ask. Otherwise say that the project enables it but this machine does not have it,
     and ask.

   Offer two options, `yes` and `no`, and read the answer trimmed and case-folded: anything but
   `yes` writes and installs nothing for ponytail. On yes, merge these keys into
   `.claude/settings.json`, keeping every key and value already there:
   ```json
   {
     "extraKnownMarketplaces": {
       "ponytail": { "source": { "source": "github", "repo": "DietrichGebert/ponytail" } }
     },
     "enabledPlugins": { "ponytail@ponytail": true },
     "env": { "PONYTAIL_SUBAGENT_MATCHER": "^(?!sdlc-reviewer$)" }
   }
   ```
   - If one of them already has another value, keep that value and tell the human.
   - After a yes, step 3 also adds this rule to the constitution: `Minimal-code guidance SHALL NOT
     drop a test or a guard.`
   - Then install it from the project root: `claude plugin marketplace add DietrichGebert/ponytail`,
     then `claude plugin install ponytail@ponytail --scope project`. If either fails, show its error,
     give the human both commands to run, and continue. Without `claude` in the shell, give
     `/plugin marketplace add DietrichGebert/ponytail`, then `/plugin install ponytail@ponytail`, to
     type in the session.
   - Tell the human to restart the session once the plugin is installed; a restart alone does not
     install it.
3. Open the gate: `node sdlc/.hooks/gate.mjs open-steer`, then write:
   - `sdlc/context/constitution.md` — replace template placeholders; ≤30 lines;
     SHALL/SHALL NOT rules only, stack facts ≤3 lines.
   - `sdlc/harness.md` — fill the commands, tools and risk areas; delete a line the project has no
     answer for.
   - 0–3 steering seeds in `sdlc/context/steering/` for areas with real
     conventions (prefer `inclusion: paths`; `always` needs strong justification).
4. Run `npx @warnyin/sdlc validate` — fix every error.
5. Show the user constitution + harness verbatim; iterate until approved.
6. Close the gate: `node sdlc/.hooks/gate.mjs close`.

Output: approved constitution + harness. Next: `/sdlc:new <task>`.
