# DECISIONS

## D-001 — Timezone-fragile unit test `formatDate` fixed locally

- **Context:** Local `npm test` on this machine (TZ `America/Los_Angeles`) failed
  `tests/formatDate.test.ts > formatDateTime > formats with fixed locale`:
  `2026-08-26T02:22:07Z` renders as `Aug 25, 19:22` in UTC-7, but the test asserted
  the UTC day (`/26/`). Upstream CI passes only because GitHub runners run in UTC.
- **Decision:** Product behavior (render **local** time in History / LatencyTimeline)
  is intentional; the test was wrong. Rewrote the assertion to derive expectations
  from the local calendar (TZ-independent, checks exact en-US shape
  `Mon D, HH:MM`). Kept uncommitted — candidate for an upstream issue/PR.
- **Result:** 73 files / 428 tests green locally. Filed upstream as
  issue [#203](https://github.com/ale94lko/llm-workbench/issues/203) +
  PR [#204](https://github.com/ale94lko/llm-workbench/pull/204) from the
  `fix/timezone-agnostic-formatdate-test` branch (fork `yepbro`).

## D-002 — Local run environment

- **Node:** project `engines` requires `>=24`; machine default is 22 → use
  `nvm use 24` (v24.14.0 installed) for every command in this repo. No `.nvmrc`
  added to keep the clone pristine.
- **Env:** `.env` copied from `.env.example` (provider keys left empty — not
  required for `npm run dev`; API keys belong in the in-app Settings vault).
- **Port:** on this machine `:3000` is occupied by a docker-proxy (a React
  dev container of another project) — do not kill it. `npm run dev`
  auto-falls back to `:3002`, or pass an explicit port:
  `npm run dev -- --port 3100`. Verified: `/api/health` → `{"status":"ok"}`,
  `GET /` → 200.
- **E2E:** `npm run test:e2e:smoke` needs a static build first (`npm run generate`,
  served from `.output/public` by Playwright's webServer on port 4173).

## D-003 — Playwright browser via cache symlink (CDN unreachable)

- **Context:** `cdn.playwright.dev` times out from this machine, so
  `npx playwright install chromium` (project needs build **1248**) cannot
  download. The cache already holds build **1255** (Chrome ~156, same major)
  from another Playwright install, and system Chrome exists at
  `/usr/bin/google-chrome`.
- **Decision:** Symlink the cached builds to the expected names:
  `~/.cache/ms-playwright/chromium{,_headless_shell}-1248 -> *-1255`.
  Version skew is one minor Chromium build; protocol-compatible in practice.
  E2E smoke passes. Fallback if it ever breaks: `use: { channel: 'chrome' }`
  in `playwright.config.ts` (system Chrome).

## D-004 — `npm run audit:ci` fails (upstream advisory drift), left as-is

- **Context:** On 2026-12-11 `npm audit --audit-level=moderate` reports
  moderate+ advisories in ~30 packages (tar, cross-spawn [critical, Windows],
  ws, zod, body-parser, happy-dom, MCP SDK, hono/nitro/nuxt dev stack…).
  Upstream allowlist (`scripts/check-npm-audit.mjs`) contains only 2 entries,
  both `expires: 2026-11-20` — already expired. Upstream CI (audit job in
  `ci.yml` and `deploy-pages.yml`) would fail today too: the advisory DB
  moved past the project's accepted baseline.
- **Decision:** Do **not** silently extend the allowlist — that is a security
  policy owned upstream. All findings are in dev/build tooling; none ship to
  the static GitHub Pages bundle except via dev-time tools. Local test suite
  does not invoke the audit gate (only its logic, via fixture reports), so
  `npm test` stays green. Candidate for an upstream issue/PR.

## D-005 — Branching model: `main` mirrors upstream, own line lives in `develop`

- **Context:** Development of the own version started on the
  `yepbro/llm-workbench` fork while upstream (`ale94lko`) stays active
  (dependabot, security fixes — see D-004 drift).
- **Decision:**
  - `main` = clean mirror of `upstream/main`, tracks `upstream/main`;
    base for upstream PRs (e.g. #204). Never commit own work here.
  - `develop` = own-version mainline, tracks `origin/develop`; feature
    branches cut from it.
  - Sync: `git checkout main && git pull --ff-only upstream main` →
    `git checkout develop && git merge main`.
  - Upstream PRs branch off `main`; own features branch off `develop`.
