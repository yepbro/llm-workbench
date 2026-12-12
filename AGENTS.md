# AGENTS.md

Project-specific rules for coding agents. Global rules live outside the
repository; machine-local facts and their rationale are recorded in
`DECISIONS.md`.

## Branching

- `develop` is the own-version mainline (D-005): feature branches are cut
  from it, one commit per task, conventional commit messages
  (`feat: ...`), no task-board ids in the message.
- Never commit own work to `main`.

## Worktree bootstrap

Agent tasks run in their own git worktree. A fresh worktree misses the
`.gitignore`d pieces; `scripts/worktree.sh` (Linux) restores them and
controls an isolated dev server. Run it from inside the worktree — any
subdirectory works (the script chdirs to the worktree root):

```bash
git worktree add -b <branch> <path> develop
cd <path>
bash scripts/worktree.sh up       # setup + dev server, one command
bash scripts/worktree.sh setup    # Node >= 24 check, .env copy, npm ci
bash scripts/worktree.sh dev      # background nuxt dev on an isolated port
bash scripts/worktree.sh status
bash scripts/worktree.sh stop
```

- Dependencies install (`npm ci --prefer-offline`) only when
  `package-lock.json` changes (sha marker in
  `node_modules/.lockfile-sha`).
- `.env` is copied once from the main checkout (or `.env.example`);
  copies are independent per worktree.
- Dev ports come from the 3100-3999 range, deterministic per worktree
  path (sha256 offset), probed for a free port with wrap-around within
  the range; the server starts with `--strictPort`, so a busy port fails
  loudly instead of letting Nuxt silently move it. Server state lives in
  `logs/dev-server.json`; startup/failure reasons in
  `logs/dev-server.log` (both gitignored, `logs/` append mode).
- `stop` only signals a process group that has members running inside
  this worktree (CWD check) — a stale runtime record can never kill a
  foreign process.
- Playwright browsers come from the shared OS cache - never download
  them from CDN inside a worktree (the CDN is unreachable from some
  networks, see D-003).
- Docker Compose uses fixed ports and image names: run compose stacks
  only from the main checkout.

## Checks

- Node >= 24 for every command (`engines` in `package.json`; the machine
  default may differ, see D-002). `scripts/worktree.sh` handles this.
- Before hand-over, all of these must be green:
  `npm run lint`, `npm run typecheck`, `npm run test:offline`.
- The Vitest coverage gate (90%/80%) is knowingly red on `develop` for
  pre-existing reasons (D-011): run `test:offline`, not `test:coverage`.
