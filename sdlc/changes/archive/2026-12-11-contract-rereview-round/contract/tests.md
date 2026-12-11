# Test contract — contract-rereview-round
<!-- cap:60 · written BEFORE code. This is the deterministic half of the contract with the AI; failing tests are generated from this table. -->

Pins use `tests/rule-pins.mjs` (`step`, `oneLine`, `nonEmpty`): an exact sentence, whitespace collapsed, in a non-empty anchor.
S4 = "When an attack round raised a blocker, the fixed contract gets one more attack round by `sdlc-quality` before build; two rounds max."
S4C = "When an attack round raises no blocker, the contract goes on to step 5."
S5 = "The note's `round` is the number of attack rounds run before build and `blockers` the number of blockers they raised in total, so a clean first round records `round=1 blockers=0`."
N5 = "`node sdlc/.hooks/journal.mjs note contract tests=<n> round=<n> blockers=<n>`"
H6 = "every row of `contract/tests.md` runs before a fast gate opens; a row added later (e.g. from review) is written red first, then built."

| # | Given / When / Then | Kind | Maps to requirement |
|---|---|---|---|
| 1 | `payload/playbook/contract.md` step 4 → states S4 verbatim, exactly once in the file | unit | A contract attack that raised a blocker is re-run once |
| 2 | step 4 → contains `Fix findings.`; the literal `one round is usually enough` is absent from the whole file | unit | same |
| 3 | step 5 (the step that writes the note) → contains N5 verbatim, exactly once in the file | unit | same |
| 4 | step 5 → states S5 verbatim | unit | same |
| 5 | step 5 → still contains pin C5 exactly once (`tests/scoped-test-commands.test.mjs`, unchanged, stays green) | unit | same |
| 6 | `sdlc/harness.md` → none of `re-review`, `attack round`, `blockers` appears; H6 still appears verbatim | unit | same |
| 7 | `init --tool claude` into a mkdtemp project → installed `sdlc/.playbook/contract.md` states S4 and S4C and contains N5 | int | same |
| 8 | step 4 → states S4C verbatim, exactly once in the file (the clean round skips the re-run) | unit | same |

## Out of scope
- Round 2 still raising a blocker, round 2 as a "repeated panel", and step 3 re-run on round-2 rows: not in the
  learner's proposal; step 4's "two rounds max" is unchanged.
- No code reads `round` or `blockers` from a `contract` event (run: `grep -rn "blockers" lib bin` → nothing;
  `grep -rnw "round" lib bin` → one field read, `lib/observe.mjs:49`, verify events only per line 51; other hits
  are comments or `Math.round`), so no CLI or observe row.
- An attack verify reopens after build is not counted in the note (`round` counts rounds before build).
- CHANGELOG wording: prose for humans, not doctrine.
