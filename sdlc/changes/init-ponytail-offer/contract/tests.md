# Test contract — init-ponytail-offer
<!-- cap:60 · written BEFORE code. This is the deterministic half of the contract with the AI; failing tests are generated from this table. -->

Pins use `tests/rule-pins.mjs` (exact sentence, whitespace collapsed). All rows map to "Init offers the ponytail plugin
and never requires it". Step 2b = the `2b. ` step of `payload/playbook/init.md`.
Q = "Claude Code only: ask whether to enable ponytail, a third-party plugin that pushes for smaller diffs; it is optional and sdlc works fully without it."
K = "Skip the question when `.claude/settings.json` already names `ponytail@ponytail`, on or off."
N = "Offer two options, `yes` and `no`, and read the answer trimmed and case-folded: anything but `yes` writes nothing for ponytail."
M = "On yes, merge these keys into `.claude/settings.json`, keeping every key and value already there:"
V = "If one of them already has another value, keep that value and tell the human."
P = "If that file is not valid JSON, leave it untouched and tell the human."
R = "Minimal-code guidance SHALL NOT drop a contract row, test or guard."
C = "After a yes, step 3 also adds this rule to the constitution:"
F = "Tell the human to restart the session and, if the plugin is not active, to type the two commands themselves:"

| # | Given / When / Then | Kind |
|---|---|---|
| 1 | step 2b → states Q, K, N, M, V and P, bounded; then C directly followed by R in backticks, and F directly followed by both `/plugin` commands in backticks | unit |
| 2 | step 2b's one JSON block parses and deep-equals: marketplace `ponytail` = github `DietrichGebert/ponytail`, `enabledPlugins` `ponytail@ponytail: true`, `env.PONYTAIL_SUBAGENT_MATCHER` `^sdlc-builder$`, and nothing else | unit |
| 3 | the matcher as a regex, over every agent file in `payload/adapters/claude/agents/` → matches `sdlc-builder` alone | unit |
| 4 | a project with those keys plus an unrelated `env` key, plugin and marketplace → after `init --tool claude`, then `update`, each key is unchanged (passes before the change) | int |
| 5 | `README.md` § Optional: use it with ponytail → its JSON block deep-equals row 2's; it introduces R with "add this rule to `sdlc/context/constitution.md`:" and gives both `/plugin` commands | unit |
| 6 | `init --tool claude` on an empty project → `.claude/settings.json` does not contain `ponytail`; the installed `sdlc/.playbook/init.md` states Q and N | int |

## Out of scope
- Whether an agent follows the step, and whether Claude Code then installs the plugin: not deterministic here, and the
  second needs the network. The rows pin what the agent is told.
- ponytail's own reading of the matcher: third-party code, checked once by hand (see Assumptions).
- The merge itself, and leaving an invalid file untouched: the agent does both, no code of ours runs, so only the wording
  (M, V, P) can be pinned. Our CLI's own handling of an invalid settings file is a separate path, unchanged here.
- CHANGELOG wording: prose for humans.
