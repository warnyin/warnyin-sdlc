# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

`@warnyin/sdlc` is a zero-dependency Node CLI that **installs an AI-SDLC framework into other
projects**: one flow, `/sdlc:new`, from a task to a reviewed pull request. Almost nothing here runs at "app" runtime — the deliverable is `payload/`, a tree of
markdown + hook scripts that `bin/cli.mjs` copies into a target project as `sdlc/`, `.claude/`,
`.cursor/rules/`, etc. When editing, always ask *"is this the installer, or is this what gets
installed?"*

## Commands

```bash
npm test                                  # full black-box suite (node --test, bare discovery)
node --test tests/validate.test.mjs       # a single test file
node --test --test-name-pattern "prune"   # a single test by name
npm run setup:dogfood                     # regenerate installer-owned mirrors (see Dogfooding)

node bin/cli.mjs init --tool claude       # exercise the CLI (use a temp dir, not this repo)
node bin/cli.mjs validate [--strict]      # structural validation; exit 1 = errors, 2 = setup error
node bin/cli.mjs update [--force]         # refresh payload + guarded prune
```

CI (`.github/workflows/ci.yml`) runs `npm test` on Node 20/22/24 plus a **pack-verify** job that
fails if `tests/`, `sdlc/`, `docs/`, or `.claude/` leak into the npm tarball, or if
`bin/`, `lib/`, `payload/` files go missing. Adding a new payload directory means checking it is
covered by `files` in `package.json`.

Releases publish from `.github/workflows/release.yml` on a pushed `vX.Y.Z` tag (npm trusted
publishing, no token). It calls `ci.yml` as its gate, so `ci.yml` must stay callable: no
permissions beyond `contents: read`, no job-level `if:` or `continue-on-error`. Do not rename
`release.yml` without updating the trusted publisher on npmjs.com. `.github/scripts/` holds
zero-dep release tooling and is deliberately outside the tarball.

## Architecture

### Three layers

1. **`bin/cli.mjs`** — the installer. Owns ownership semantics, scaffolding, adapter
   rendering, and the guarded prune in `update`. Its terminal presentation lives in sibling CLI-only modules:
   `bin/detect.mjs` (which tools a project already uses + where each adapter lands),
   `bin/ui.mjs` (colour gating, glyphs, post-install summary), `bin/multiselect.mjs` (the
   checkbox picker, written as a pure reducer plus a thin raw-mode loop so it is testable
   without a TTY). **These must not move into `lib/`** — `lib/` is copied into user projects and
   the hooks that import it never see a `node_modules/`.
2. **`lib/*.mjs`** — pure-ish logic shared by three consumers: the CLI, `scripts/validate.mjs`,
   and the *installed* hooks. `lib/` is copied verbatim into `sdlc/.hooks/lib/` at install time,
   so **every `lib/` module must import only `node:*`** and must not assume repo-relative paths.
3. **`payload/`** — what lands in user projects: `playbook/` (what each command does), `templates/`
   (seeds), `adapters/` (per-tool rules files + Claude commands and the reviewer agent),
   `hooks/` (Claude Code hook scripts).

### Ownership model (the core installer invariant)

`sdlc/.state/manifest` stores `sha256  path` for every payload-owned file. `installFile()` decides:
missing → write · byte-equal → claim · different → **user's, keep + warn** · in `update` mode and
disk hash == old manifest hash → refresh. Content is EOL-normalized to `\n` before hashing so
Windows checkouts don't churn.

**Seeds vs payload-owned**: `sdlc/config.yaml`, `context/constitution.md`, `harness.md` are seeded
once and never manifested (user-owned from birth). `sdlc/.playbook/`, `sdlc/.hooks/`, and the
`.claude/` adapter trees are manifested and refreshed by `update`.

**`bin/shipped-hashes.json`** lists the hash of every file any release installed. It lets `update`
reclaim, or delete, a file the manifest lost, and replace our unedited block inside `AGENTS.md` and
the other shared files. The prune allowlist in `lib/manifest.mjs` keeps covering the paths of removed
commands, agents and skills, or an upgrade would leave them behind.

**Prune is guarded six ways** (`lib/manifest.mjs` + the loop in `cmdUpdate`): allowlisted path
prefixes, structural path safety, no symlink in any segment, disk hash must match the manifest
or the ledger,
realpath containment inside the project, and a 50-file blast cap, on files the
ledger cannot account for, requiring `--force`. Treat the
manifest as untrusted user-writable input — this is the data-loss surface in other people's repos.

Claude hooks are merged into the user's `.claude/settings.json` by `lib/settings-merge.mjs`.
Ownership marker is the substring `sdlc/.hooks/` in the hook command; entries without it are the
user's and are never touched.

### Caps

`lib/caps.mjs` is the **single source of truth** for artifact line budgets. Templates repeat the
numbers in `<!-- cap:N -->` comments and `tests/caps-sync.test.mjs` fails the build on drift — so a
cap change touches `lib/caps.mjs` *and* the template comment in the same commit. `countEffectiveLines`
excludes frontmatter, blank lines, and single-line HTML comments.

### Hooks

Installed at `<project>/sdlc/.hooks/` with `lib/` as a sibling. Rules:

- **Always fail open** — every hook ends with `.catch(() => process.exit(0))`. Our tooling must
  never block someone's session.
- **Always drain stdin** via `readStdinJson()` from `_shared.mjs`, which has a 1s grace timeout and
  pauses/unrefs stdin. Reading stdin naively hangs when a playbook invokes a hook interactively —
  this has regressed before (`tests/stdin-hang.test.mjs`).
- **Symlink discipline**: `guard-writes.mjs` compares the *lexical* path claim against the
  *realpath*-resolved one and denies on divergence. A symlink must never weaken a write-lock.
- The constitution gate is TTL'd state in `sdlc/.state/phase.json`, opened by `gate.mjs open-steer`.
- **Network**: only the update check reaches out — one GET per project per 24 h, made by
  `check-update.mjs`, a detached helper (not a registered hook) that `_update-notice.mjs` spawns
  with a minimal env. SessionStart never waits on it. Every test that runs SessionStart must
  set `NO_UPDATE_NOTIFIER` (the shared `runHook` does); `WARNYIN_SDLC_REGISTRY_URL` points
  the check at a local stub.

Known accepted gap (documented in `docs/design.md`): hook matchers cover `Edit|Write|MultiEdit|
NotebookEdit` only, so `Bash` can bypass write-locks. The validator is the backstop.

### Testing

Black-box by design: `tests/helpers.mjs` spawns the **real CLI** via `spawnSync` into `mkdtemp`
directories that are cleaned up in `t.after`. Never write test fixtures into the repo. Security
regressions (path traversal, symlink escapes, prune scope) have a dedicated file —
`tests/security-regressions.test.mjs` — and new guard behavior belongs there.

## Conventions

- Node ≥ 20, ESM `.mjs`, **zero runtime dependencies** — `node:*` only. Do not add npm deps.
- Entrypoint guards must realpath `process.argv[1]` before comparing to `import.meta.url`; npx
  invokes through a `node_modules/.bin` symlink and a naive comparison makes the CLI a silent no-op.
- A behavior change updates **both** the payload source and its test in the same change.
- `docs/design.md` is the anti-garbage ledger: every mandatory artifact must justify its token
  residency there. If you add or remove an artifact, update that table.

## Dogfooding

This repo runs its own framework: work goes through `/sdlc:new`, and `sdlc/harness.md` +
`sdlc/context/constitution.md` are the project's real config. `sdlc/changes/archive/` is history from
before 1.0.0. The installer-owned mirrors
(`sdlc/.playbook/`, `sdlc/.hooks/`, `sdlc/.state/`, `.claude/`) are **gitignored** — after a fresh
clone run `npm run setup:dogfood` to regenerate them, and re-run it after editing anything under
`payload/` so the local `/sdlc:*` commands and hooks reflect your changes. An update notice in this repo
means run `npm run setup:dogfood`, never `npx @warnyin/sdlc@latest update` — that would replace
the mirrors with the published payload instead of your local `payload/`.
