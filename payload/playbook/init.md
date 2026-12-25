# /sdlc:init — configure the harness (run once per project)

The only planned blocking human gate in the framework: the human approves the
policy the AI will then drive under.

1. Read `sdlc/config.yaml`, the repo README, manifest files (package.json etc.),
   and skim the top-level structure. Do NOT deep-read the codebase.
2. Interview the user briefly (≤6 questions): what the project is, hard rules the
   agent must never break, test command, risk areas (security/payments/data-loss),
   and how autonomous shipping should be (adjusts `## Autonomy policy`).
2b. Claude Code only: ask whether to enable ponytail, a third-party plugin that pushes for smaller
   diffs; it is optional and sdlc works fully without it. Skip the question when
   `.claude/settings.json` already names `ponytail@ponytail`, on or off. Offer two options, `yes`
   and `no`, and read the answer trimmed and case-folded: anything but `yes` writes nothing for
   ponytail. On yes, merge these keys into `.claude/settings.json`, keeping every key and value
   already there:
   ```json
   {
     "extraKnownMarketplaces": {
       "ponytail": { "source": { "source": "github", "repo": "DietrichGebert/ponytail" } }
     },
     "enabledPlugins": { "ponytail@ponytail": true },
     "env": { "PONYTAIL_SUBAGENT_MATCHER": "^sdlc-builder$" }
   }
   ```
   - If one of them already has another value, keep that value and tell the human. If that file is
     not valid JSON, leave it untouched and tell the human.
   - After a yes, step 3 also adds this rule to the constitution: `Minimal-code guidance SHALL NOT
     drop a contract row, test or guard.`
   - Tell the human to restart the session and, if the plugin is not active, to type the two
     commands themselves: `/plugin marketplace add DietrichGebert/ponytail`, then
     `/plugin install ponytail@ponytail`.
3. Open the gate: `node sdlc/.hooks/journal.mjs open-steer`, then write:
   - `sdlc/context/constitution.md` — replace template placeholders; ≤30 lines;
     SHALL/SHALL NOT rules only, stack facts ≤3 lines.
   - `sdlc/harness.md` — fill tools, the test commands (a fast or single command the project lacks stays `<cmd>`), sandbox notes; adjust the
     routing, triage, and Autonomy policy tables to this project.
   - 0–3 steering seeds in `sdlc/context/steering/` for areas with real
     conventions (prefer `inclusion: paths`; `always` needs strong justification).
4. Run `npx @warnyin/sdlc validate` — fix every error.
5. Show the user constitution + harness verbatim; iterate until approved.
6. Close the gate: `node sdlc/.hooks/journal.mjs close`.

Output: approved constitution + harness. No change folder is created here.
