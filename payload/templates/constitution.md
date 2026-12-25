# Constitution — <project>
<!-- cap:30 · ALWAYS LOADED: every line here costs tokens in EVERY turn. Prove residency or move it to steering. -->

## Stack (facts only, max 3 lines)
- <runtime / framework / db — one line each>

## Hard rules (SHALL / SHALL NOT only — no advice)
- The agent SHALL take every task through `/sdlc:new` and SHALL NOT merge.
- The agent SHALL prove by running it any assumption that removes work ("already covered",
  "unchanged", "harmless") — or say it is unverified.
- A behavior change SHALL carry its test and its `sdlc/specs/` edit in the same PR.
- <add a rule each time the agent misbehaves; each new rule must displace an old one once the always-budget (60 lines) is full>
