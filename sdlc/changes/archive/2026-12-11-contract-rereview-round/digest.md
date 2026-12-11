# Digest — contract-rereview-round (learner proposal from #19)

- Shipped: `contract.md` step 4 runs one more `sdlc-quality` round when a round raised a blocker (two max) and sends a clean round straight to step 5. The step 5 note line is now `note contract tests=<n> round=<n> blockers=<n>`, with both fields defined. The rule was removed from `sdlc/harness.md`; this repo now reads it from its installed playbook.
- Specs merged: `test-contract` (+1 requirement). No `⚠ MODIFIED` drift. Step 1b found nothing superseded.
- Assumptions: tier standard per triage. The human chose the full pipeline and removing the rule from harness. No code reads `round`/`blockers` from a contract event (both greps were run). The note counts rounds before build only.
- Contract: 2 attack rounds, 2 blockers in round 1 (an uncovered clean-exit scenario; a proof that covered only `blockers`, not `round`). Round 2 had no blockers. Note: `tests=8 round=2 blockers=2`, the first use of the new fields.
- Verify: 1 round. The fast gate ran 17 test files, 317 pass, 2 skipped. The final gate ran `npm test`, 986 pass, 0 fail, 5 skipped (Windows symlink tests), exit 0.
- Self-produced: both verify gates are `mode=solo`. There was no evals.md and no evaluator, so the main loop judged its own work.
- Review: no panel ran and no review note exists. There was no signal (standard, 6 files, one Delta, no lenses). The main loop made that call.
- Tokens: 872 in / 474.3k out (contract 111.3k out). Not costed, because config.yaml has no price for this model.
- Learner: nothing proposed. It was one occurrence, and the constitution and harness are both at their caps.
- Freed / waiting: none.
