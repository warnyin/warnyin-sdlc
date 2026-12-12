# Digest: update-notice-timing-flake (vibe)

- Shipped: `tests/update-notice.test.mjs` drops `timedAgainstControl`. Row 6 runs a plain session.
  Row 7 proves by event order that the hook exits before the never-answered registry connection
  closes, then that the checker's fetch timeout does close it.
- Why: row 6 failed 1 of 6 full Windows runs (`hook took 4339 ms vs 498 ms opted out`). The 1 s margin
  measured spawn latency under suite load (up to 605 ms gap measured), not network waiting.
- Spec deltas: none (test-only).
- Assumptions: load-not-hook (measured), new row 7 check is live (fails with `child.unref()` removed),
  wall-clock class swept (change-artifacts row 31 kept as is).
- Verify: fast gate full `npm test` 5/5 green on Windows (991 tests, 0 fail), file 3/3 on Linux (WSL).
  The final gate was skipped by tier, so the full suite never ran as a separate final gate before ship.
- Self-produced: every verify note is `mode=solo`. The agent ran and judged all results; no panel took part.
- Journal: duplicate build/verify notes come from re-running `journal.mjs note` while locating the
  live journal (`sdlc/.state/journal/<id>.ndjson`). The last notes were written after the code was final.
- Cost: not journaled per change.
- Learner: no durable lesson. Re-check if journal-location confusion or another timing flake recurs.
- Freed / waiting: none.
