# Digest — late-archive-guards (issue #19)

- Shipped: `archive` warns, before any write, when the last review note has no `files=` or no count above 0, and when no `contract` has a `ts` before every `build` (vibe exempt); review notes carry `files=<n>`; ship.md gains step 1b (stale-Delta check, dated `Superseded at ship` line) and two digest lines.
- Specs merged: `spec-merge` (+2 requirements), `review-panel` (+1), `flow-journal` (+3). No `⚠ MODIFIED` drift; step 1b found nothing superseded (HEAD unchanged since the Delta was written).
- Assumptions: tier standard by the human's choice; stale Delta vs main is prose only; tier folding dropped — `validate --strict` already refuses any tier outside `vibe|standard|deep` (run).
- Contract: one `sdlc-quality` round, 6 blockers fixed (journal read moved before writes, ts-ordered and fail-closed, canonical `files`, last-wins both ways, `files=<n>` in the note command lines, step 1b created); no second round ran. 54 tests; pins R5 and S14 updated.
- Verify: 1 round. Fast gate scoped (35 files, 634 pass, 3 skipped symlink tests); final gate `npm test` 978 pass, 0 fail, 5 skipped.
- Self-produced: both verify gates are `mode=solo` — no evals.md, no evaluator; the main loop judged its own work.
- Review: no panel ran and no review note exists — no signal (standard, 10 files, no lenses, no auth/payments/data). That call was the main loop's.
- Tokens: 416 in / 295.5k out (contract 166.9k out, verify 99.1k, ship 3.1k); uncosted — no price for this model in config.yaml.
- Learner proposal awaiting the human (not applied): in `sdlc/harness.md` contract-rows bullet, a contract whose panel raised blockers gets one re-review round before build, and the `contract` note records the round and blocker count.
- Freed / waiting: none.
