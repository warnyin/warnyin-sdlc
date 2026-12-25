# /sdlc:steer — change the rules the agent loads

The only way to edit `sdlc/context/constitution.md`, which every session pays for.

1. `node sdlc/.hooks/gate.mjs open-steer`
2. Apply the requested edits:
   - New knowledge → a steering file (`sdlc/.playbook/templates/steering.md`) with the least
     resident mode that works: `agent` > `manual` > `paths` > `always` (always needs a reason).
   - Constitution: SHALL / SHALL NOT lines only, 30 lines at most. When the always-loaded budget
     (60 lines) would overflow, name the line that is demoted or deleted first.
3. Offer to delete rules that no longer apply, and any line naming a removed command or step. Remove
   what the human agrees to.
4. `npx @warnyin/sdlc validate` — green, warnings about removed commands included.
5. `node sdlc/.hooks/gate.mjs close`
