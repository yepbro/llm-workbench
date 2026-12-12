# AGENTS.md

Project-specific rules for coding agents. Machine-local facts and their
rationale live in `DECISIONS.md`.

- All project content (code, comments, docs, commits) is in English.
- Keep these instructions brief and minimally sufficient, without losing
  meaning.

## Branching

- `develop` is the own-version mainline (D-005): feature branches are cut
  from it; one commit per task; conventional messages (`feat: ...`), no
  task-board ids. Never commit own work to `main`.
- Merge completed tasks into `develop` automatically (rebase in the
  worktree, then `git merge --ff-only`) once the review round passes —
  no user command needed. Push only on explicit request.

## Worktree bootstrap

One git worktree per task. `scripts/worktree.sh` (Linux) restores the
gitignored pieces and controls an isolated dev server. Run it inside the
worktree, any subdirectory:

```bash
git worktree add -b <branch> <path> develop
cd <path> && bash scripts/worktree.sh up   # setup + dev server
```

Other commands: `setup`, `dev`, `stop`, `status`.

- `npm ci --prefer-offline` runs only when `package-lock.json` changes
  (sha marker in `node_modules/.lockfile-sha`).
- `.env` is copied once from the main checkout (fallback:
  `.env.example`); copies are independent per worktree.
- Ports 3100-3999, deterministic per worktree path (sha256 offset),
  probed free, started with `--strictPort`; state in
  `logs/dev-server.json`, log in `logs/dev-server.log` (gitignored).
- `stop`/`dev` signal a process group only when a member runs inside
  this worktree (CWD check) — stale records never kill foreign
  processes.
- Playwright browsers: shared OS cache only (CDN unreachable, D-003).
- Docker Compose: fixed ports/images — main checkout only.

## Checks

- Node >= 24 for every command (`engines` in `package.json`; the machine
  default may differ, see D-002) — `scripts/worktree.sh` handles this.
- Before hand-over: `npm run lint`, `npm run typecheck`,
  `npm run test:offline` must be green.
- The coverage gate (90%/80%) is knowingly red on `develop` (D-011): run
  `test:offline`, not `test:coverage`.
