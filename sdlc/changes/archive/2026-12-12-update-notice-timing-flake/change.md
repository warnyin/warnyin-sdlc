---
id: update-notice-timing-flake
tier: vibe
status: shipped
spawned-from: [update-notice-test-starvation]
---
# Change: update-notice rows 6/7 stop timing the hook against a control
<!-- cap:40 · vibe tier = one file, no contract. Reversible, no behavior-contract change, ≤2 files. -->

## Why (≤3 lines)
Row 6 failed 1 of 6 full Windows runs (`hook took 4339 ms vs 498 ms opted out`), not seen when run alone
(10/10). The 1 s margin over an opted-out control measures spawn latency under suite load, not waiting
on the network; row 6's stub answers at once, so its bound could not catch that bug anyway.

## Assumptions
- Load, not the hook: hook-minus-control gap measured idle 6–130 ms, under 20-core CPU burners −58–78 ms,
  during a concurrent `npm test` −9–605 ms (40 samples). The hook spawns the checker `detached`,
  `stdio: 'ignore'`, `unref()` (payload/hooks/_update-notice.mjs:59–63) and awaits nothing.
- Row 7's new order check is live: with `child.unref()` removed from the payload (the hook waits on its
  checker), row 7 fails "the hook exited only after the registry request was given up"; payload restored.
- Class swept: `grep -an "\.ms\b\|ms -\|Date.now() - started\|timedAgainst" tests/*.mjs` → besides this
  file, only change-artifacts row 31 (`r.ms < 5000`, a 200 000-char line parse guard). Left as is: an
  absolute bound 10× its work is the point of that row, and it failed in none of the 6 full runs.
- Test-only: no payload, lib or bin change, so no spec delta.

## Tasks
- [x] T1 `tests/update-notice.test.mjs`: drop `timedAgainstControl`; row 6 runs a plain session; row 7
  asserts the stub's never-answered connection is still open (or not yet made) when the hook exits,
  then that the checker's timeout does close it

## Receipt (filled at ship)
- files touched: tests/update-notice.test.mjs · test result: full `npm test` 5/5 green on Windows
  (991 tests, 986 pass, 0 fail, 5 skipped each); update-notice file 3/3 on Linux (WSL, Node 22) · cost: not journaled
