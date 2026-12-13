# Test contract — evaluator-journal-path
<!-- cap:60 · written BEFORE code. This is the deterministic half of the contract with the AI; failing tests are generated from this table. -->

Pins use `tests/rule-pins.mjs` (`assertSentence`, `oneLine`, `nonEmpty`, `body`): an exact sentence, whitespace collapsed.
J = "The change's journal is `sdlc/.state/journal/<id>.ndjson`, plus `sdlc/changes/<id>/journal.ndjson` when that file exists; `sdlc/.state/journal.ndjson` holds only events with no active change and is never read as the change's journal."
S1, S3 = the pins of the same names in `tests/gate-rules-second-pass.test.mjs`, unchanged.
R5 = "Once the change's journal shows a fast pass" (review.md's journal-decided panel rule).

| # | Given / When / Then | Kind | Maps to requirement |
|---|---|---|---|
| 1 | `payload/playbook/verify.md` → states J verbatim, exactly once in the file, before the line `Pick the gate from the change's journal` | unit | The evaluator judges a fixed evidence bundle |
| 2 | `payload/adapters/claude/agents/sdlc-evaluator.md` body → states J verbatim, exactly once, after S3 | unit | same |
| 3 | verify.md still states S1 and sdlc-evaluator.md still states S3, each as a bounded sentence, exactly once | unit | same |
| 4 | `lib/journal.mjs` → `liveJournalPath(root,'x')`, `legacyJournalPath(root,'x')`, `globalJournalPath(root)` relative to `root` are, in `/` form, `.state/journal/x.ndjson`, `changes/x/journal.ndjson`, `.state/journal.ndjson`; J names each as `sdlc/` + that path with `x` → `<id>` | unit | same |
| 5 | write-side guard (passes before the change): `init --tool claude`, a change `demo`, `journal.mjs set-active demo`, `journal.mjs note verify result=pass` → the event is in `sdlc/.state/journal/demo.ndjson`; `sdlc/.state/journal.ndjson` holds no `verify` event | int | same |
| 6 | same init → installed `sdlc/.playbook/verify.md`, `sdlc/.playbook/review.md` and `.claude/agents/sdlc-evaluator.md` each state J | int | same |
| 7 | `payload/playbook/review.md` → states J verbatim, exactly once in the file, before R5 | unit | same |
| 8 | in each of verify.md, review.md and sdlc-evaluator.md, with J's one occurrence removed, neither `.ndjson` nor `.state/journal` remains (no other journal path is named, the global one included) | unit | same |

## Out of scope
- Whether a real evaluator run reads the right file: an LM's behavior, not deterministic. Rows 1, 2, 7 pin what it is
  told; rows 4–5 pin that what it is told is where the journal is.
- Delivery to installed projects by `update`: the ownership refresh is generic and pinned by the update suites; these
  files are payload-owned like every other playbook file.
- The learner prompt and ship.md step 3 (`its journal.ndjson`): they run after archive, on the sealed journal.
- An archived change's journal (`changes/archive/<date>-<id>/journal.ndjson`): verify and review do not run after ship.
- CHANGELOG wording: prose for humans, not doctrine.
