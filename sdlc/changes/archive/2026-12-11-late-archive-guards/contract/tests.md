# Test contract — late-archive-guards
<!-- cap:60 · written BEFORE code. This is the deterministic half of the contract with the AI; failing tests are generated from this table. -->

Archive rows (1-16) run the real CLI in a mkdtemp project: stage a `verified` change, write `sdlc/.state/journal/<id>.ndjson`
(the live stream; `changes/<id>/journal.ndjson` = legacy), run `archive`, read exit code, stderr, stdout, the merged spec.
"warns X" = one stderr line names the change id and X; "silent" = no guard line. A warning never changes exit 0 or the merge.
NO_FILES = `does not say what the panel saw`; NO_PANEL = `no review panel saw`; LATE = `contract came after the build`;
NONE = `no contract was recorded before the build`; COUNT(n) = stdout line `⚠ <n> late-archive warning(s) above — name each in the digest`.

| # | Given / When / Then | Kind | Maps to requirement |
|---|---|---|---|
| 1 | last review `blockers=0 mode=solo closed=human files=0` → warns NO_PANEL, spec merged, exit 0, COUNT(1) | int | archive warns when the review saw no code |
| 2 | last review has no `files` key → warns NO_FILES (not NO_PANEL), ships | int | same |
| 3 | last-wins: `files=7` silent; `files=0` then `files=7` silent; `files=7` then `files=0` warns NO_PANEL; `files=7` then `skipped=no-signal` silent; `files=7` then `skipped=""` silent | int | same |
| 4 | `files` as string, one case each: `3`,` 3 `,`99999999999999999999` silent; `0`,`-1`,`3x`,`007`,`3.0`,`+3`,`1e3`,`0x3`,`٣`,`` warn NO_PANEL | int | same |
| 5 | `files` non-string: JSON `7` silent; `null`, `[7]`, `{}`, `true` warn NO_PANEL | int | same |
| 6 | event name ` Review ` with `files=0` warns NO_PANEL; no review event at all, or only `skipped` ones → no review warning | int | same |
| 7 | journal `build` then `contract` (ts order), tests.md present → warns LATE, ships | int | archive warns when no contract preceded the build |
| 8 | no `contract` event → warns NONE: with a `build`, and with no `build` at all | int | same |
| 9 | ts decides, not file order: `contract` written first in the file but with a later `ts` than `build` → warns LATE; `contract` with no `ts` → warns; `build` with no `ts` and a valid `contract` → warns; equal `ts` → warns | int | same |
| 10 | `contract` strictly before every `build` (a later second `build` too) → silent; ` Contract ` / `BUILD` names fold to the same → silent | int | same |
| 11 | tier `vibe` with no contract event → no contract warning; tier `deep` (evals.md present) → warns NONE | int | same |
| 12 | legacy stream only, review `files=0` → warns NO_PANEL; `contract` in legacy, later-`ts` `build` in live → silent | int | both |
| 13 | trips both → two warnings and COUNT(2); trips neither → no `late-archive warning(s)` on stdout | int | both |
| 14 | guards run before any write: a journal tripping both, plus a MODIFIED of a missing requirement → exit non-zero, specs byte-equal, change.md still `verified`, no `archived:` line | int | both |
| 15 | archive target dir already exists → exit non-zero, specs untouched (unchanged behaviour) | int | both |
| 16 | a `Superseded at ship (2026-08-10): …` line under `## Assumptions` → merged spec does not contain `Superseded at ship` | int | A stale Delta is corrected before archive |
| 17 | review.md step 4 carries P1 (exact) once: "`files=<n>` is the number of paths in the change's diff handed to the panel; when `git diff HEAD <tree>` is empty because the change's code is already committed, the panel gets the diff of the change's own commits instead, and `files` counts those paths." | unit | A review note says how many files |
| 18 | review.md step 4 carries R5' `` `node sdlc/.hooks/journal.mjs note review blockers=<n> mode=<panel\|solo> files=<n> base=<tree>`. `` and the closed line `` `node sdlc/.hooks/journal.mjs note review blockers=0 mode=solo closed=human files=<n> base=<tree>`. ``; the R5 pin (digest-followups) and S14 pin (gate-rules-second-pass) are updated to these | unit | same |
| 19 | ship.md step 4 carries S1 (exact): "A review note with `files=0` or without `files` is not review evidence, `closed=human` included, and the digest SHALL say no panel saw the change's code." | unit | The digest says when no panel saw the code |
| 20 | ship.md has a new step `1b.` between steps 1 and 2 carrying S2 (exact): "Before archive, read each Delta against the living spec it merges into and the current code; a part a later change replaced or the owner removed is corrected in change.md, with a line `Superseded at ship (<YYYY-MM-DD>): <requirement> — <what changed and why>` under `## Assumptions`, and the digest names each such line." | unit | A stale Delta is corrected before archive |
| 21 | ship.md step 4 carries S3 (exact): "When archive warns that no contract preceded the build, the digest SHALL carry a line naming the gap, and a contract/tests.md written at ship starts with a line saying it was written at ship, after the build." | unit | A late contract is named, never hidden |
| 22 | each of P1, S1, S2, S3 occurs exactly once across all of payload/ (whitespace-collapsed count) | unit | all prose rows |

## Out of scope (explicitly untested + why)
- Whether a Delta is stale against main — archive cannot know it; ship.md prose only, by the human's choice (rows 16, 20).
- "Code already committed → panel gets the commits' diff, `files` never 0 for that reason" — prose only (row 17); no test
  runs a review panel or git.
- A change with no review event at all stays silent: ship's precondition (review signals with no `review blockers=0`
  note) already routes it to /sdlc:review — read in ship.md, not re-run here.
- A key given twice in one note — `journal.mjs note` stores one value (read, lines 90-97); archive never sees two.
- Tier outside `vibe|standard|deep` (` Vibe `, `x`, none): `validate --strict` refuses it before archive reads a journal
  (lib/validate.mjs:66; seen refusing in the first red run) — no guard sees it.
- Other pins (`playbook-budgets`, `anti-loop-rules`, `gate-moving-target`, autopilot row 21): full suite at verify.
