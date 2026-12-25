# sdlc rules card
<!-- ≤25 lines · embedded in the rules file of every tool except Claude Code. -->

- Every task follows `sdlc/.playbook/new.md`: plan → branch → build, tests and PR → review → report.
- State the plan, assumptions and risks, then wait for the human's go before writing code. Push,
  open a PR and comment only inside a plan the human approved. Never merge.
- Read `sdlc/context/constitution.md` before you start; its rules are hard.
- Before editing an area, read any `sdlc/context/steering/` file whose `pathMatch` covers it.
- A behavior change carries its test, and its edit to `sdlc/specs/<capability>/spec.md`, in the
  same PR.
- An assumption that removes work ("already covered", "unchanged", "harmless") is a claim about the
  code: run it and prove it, or say it is unverified.
- A command argument the human did not type is a question, never a guess.
- Run the `test command` from `sdlc/harness.md`; its exit code decides. Never weaken a test to pass.
- Never cut input validation, data-loss handling, security or accessibility to make a diff smaller.
- Constitution edits go through `sdlc/.playbook/steer.md`. Never hand-edit `sdlc/.state/**`.
- `npx @warnyin/sdlc validate` must be green before you say the work is done.
