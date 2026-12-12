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

## D-006 — Provider model rebuilt on a local registry; old providers and vault removed

- **Context:** The fork is becoming a personal local tool. Upstream hardcoded
  six providers (openai/anthropic/gemini/groq/ollama/lmstudio) across a closed
  union type, `providerModels.ts`, duplicated lists in stores/UI/validators,
  exporters, and an AES master-password vault in the browser.
- **Decision (branch `feature/local-provider-registry`):**
  - New single source of truth `app/config/providers.ts`: providers with
    kind/baseUrl/auth/envKey/sessionHeader and models with costs; `ProviderId`
    and `PROVIDER_IDS` derive from it. Adding a provider = one new entry.
  - Providers: **zai** (GLM Coding Plan, OpenAI-compatible
    `https://api.z.ai/api/coding/paas/v4`), **opencodego** (OpenAI-compatible
    `https://opencode.ai/inference/go/openai/v1`, sends `x-opencode-session`
    per run + identifying UA), **openrouter**, plus kept **ollama** and
    **lmstudio** (local discovery). Old cloud providers (openai/anthropic/
    gemini/groq) deleted everywhere, no data migration (user decision).
  - Keys: `.env` → build-time `__PROVIDER_KEYS__` Vite define (nuxt.config
    imports the registry; vitest.config injects test keys). Vault, crypto,
    session key storage, SecurityVault/ApiKeyManager UI removed; legacy vault
    localStorage keys wiped on boot.
  - `buildProviderRequest` is kind-driven (`openai-compatible` template +
    ollama NDJSON); exporter snippets collapsed to the same two shapes; MCP
    tools always openai-style.
  - Slot sanitization replaces `DEPRECATED_MODEL_MAP` migration: unknown
    provider/model pairs reset to defaults (`zai`/`glm-5.3-flash`).
  - Found and fixed a pre-existing bug while testing: `addSlot` used
    `Date.now()` ids — two slots added in the same millisecond collided and
    `removeSlot` deleted both; ids now carry a random suffix.
- **Checks:** lint, typecheck, static generate, e2e smoke green; unit suite
  **360/360** after the review round.
- **Review:** one round by a separate reviewer agent (deepseek-v4.1-flash) on
  the task commit. Accepted and fixed: un-migrated `ollamaModels` assertion
  (P1-1), incomplete legacy-vault purge (P1-2 — three more storage keys and
  the combined blob now wiped, secret fields scrubbed), persisted judge
  config never sanitized (P1-3), `ProviderId` collapsing to `string`
  (P2-1 — `as const satisfies`), `sanitizeSlots` crash on malformed storage
  (P2-2), endpoint URL leaking as LM Studio bearer token (P2-3), exported
  OpenCode Go snippets missing the session header (P2-4), stale vault
  documentation across SECURITY/architecture/assurance/hardening/roadmap/
  templates (P2-5), dead-end i18n copy (P2-6); plus P3 cleanups: dead code
  removed, session id stable across tool continuations, LM Studio `/v1`
  normalization shared, air-gapped sanitize guard, registry test + coverage
  include, proxy sessionId test, e2e title.

## D-007 — Model-first Compare selector with vendor-grouped catalog

- **Context:** The selector offered provider-then-model; model ids collide
  across providers (glm-5.3-flash on zai/opencodego, sometimes under different
  API ids like z-ai/glm-5.3-flash on OpenRouter), and the catalog had no
  release-lab metadata.
- **Decision (branch `feature/model-first-selector`):**
  - Registry gains `ModelConfig.vendor` (required, drives grouping) and
    `releasedAt` (optional, from provider model APIs).
  - `app/lib/modelGroups.ts` dedupes entries by vendor+label with a
    per-provider id map (`modelIdByProvider`); groups alphabetical; within a
    group dated models first (newest on top), undated after them in reverse
    alphabetical order.
  - Model dropdown first; picking a model auto-resolves the provider (first
    registry provider offering it). Provider select is disabled when only one
    provider offers the model, otherwise lists only those providers.
  - Slots resolving to no catalog entry render a synthetic "(custom)" option.
- **Review:** one round (deepseek-v4.1-flash), verdict PASS with 2×P2 + 5×P3;
  fixed P2-1 (DeepSeek label mismatch broke dedupe), P2-2 (interaction tests
  for auto-resolve/id-remap), P3-1 (dead helper removed), P3-2 (synthetic
  option), P3-3 (README/CHANGELOG), P3-4 (vendor/releasedAt test coverage).
  Known follow-up (not this task): metrics aggregation still buckets by
  modelId alone (P3-5).
- **Checks:** lint, typecheck, 370/370 unit tests green.

## D-008 — Compare slot limit raised from 4 to 8 (MAX_SLOTS)

- **Context:** The four-slot cap was a hardcoded upstream product choice
  (`addSlot` guard, selector header/Add button), not an architectural one.
- **Decision:** Extracted to `MAX_SLOTS = 8` in `useModelSlotsStore.ts`;
  selector header, Add visibility and unit tests derive from the constant;
  the response grid gains `xl:grid-cols-3 2xl:grid-cols-4` for >4 slots;
  tagline and docs updated. Review caught the sanitizer still truncating at
  4 (`slice(0, 4)`) — slots 5–8 would have silently vanished on reload;
  fixed to `MAX_SLOTS` with a regression test, plus bounded loops in tests.
- **Checks:** lint, typecheck, 372/372 unit tests green.

## D-009 — User Data prompt field

- **Context:** The user wanted a dedicated "User Data" textarea under the
  User Prompt — reference content sharing the dynamic-variable pool.
- **Decision (branch `feature/user-data-field`):**
  - `usePromptStore` gains `userData`; `detectVariables` scans all three
    fields; `interpolatedUserMessage` composes user prompt + trimmed
    interpolated data with a blank-line separator (empty/whitespace data is
    dropped).
  - Data travels as part of the user message (after the prompt), so provider
    request shapes, proxy and exporters stay untouched; token estimates
    include it.
  - Persisted everywhere prompts are: saved prompts + revisions
    (`SavedPromptDraft.userData`), history entries, `.prompt` files
    (`## User Data` body section, optional — old files parse unchanged).
  - Compare exports (SDK/cURL/etc.) use the composed user message.
- **Checks:** lint, typecheck, 377/377 unit tests green.

## D-010 — Per-slot temperature override

- **Context:** Temperature was global for all selected models; the user wants
  per-model values, with the Generation card value acting as the default.
- **Decision:** `SelectedModel.temperature?: number` (persisted with slots);
  a compact number input per slot in ModelSelector (empty = inherit, clamped
  via `resolveGenerationParams` like the global field);
  `runSlotStream` sends `slot.temperature ?? promptStore.generation.temperature`
  — judge calls (no slot) use the default. Max tokens stay global.
  "Available" gating per model (some models ignore temperature) is left to
  the provider: unsupported values surface as provider errors, no capability
  flag in the registry yet.
  The per-slot input always renders an explicit value: the global default
  when no override is set (user request — default written into the field,
  not a placeholder); clearing the field restores inheritance.
  `.prompt` files and saved-prompt exports record the *global* temperature;
  per-slot overrides are intentionally not part of those formats (documented
  limitation).
- **Review:** one round (deepseek-v4.1-flash), verdict PASS; fixed P2-1
  (code exporter used global temperature instead of the first slot's
  override), P3-1 (sanitizeSlots now clamps finite overrides and drops
  malformed ones; reset slots lose the override), P3-2 (backup scrubber
  carries slot temperature), P3-3 (aria-label on the input), P3-4 (single
  access path via providerStore), P3-5 (hint states max tokens is global),
  P3-6 (0-kept / garbage / clamp test cases).
- **Checks:** lint, typecheck, 385/385 unit tests green.

## D-011 — Context & Documents (RAG) removed

- **Context:** User decision — the RAG feature (document upload, chunking,
  embeddings, prompt injection) is not needed in the personal tool.
- **Decision:** Deleted `app/lib/rag/*`, `useRagStore`,
  `RagDocumentsPanel`, their tests and the i18n `rag` catalog block;
  `useCompareRunner` runs the plain interpolated prompts again (User Data
  composition unaffected). Transformer/embedding-related code paths had no
  dedicated dependencies. README features and architecture/roadmap docs
  updated.
- **Review:** one round (deepseek-v4.1-flash), verdict FAIL on P1-1 — the
  RAG-branch removal left dead `baseVars`/`queryText` locals that broke the
  lint gate (missed by a weak pre-commit check, caught by the reviewer who
  reproduced it against the parent commit). Fixed with the other findings:
  test-file EOF/blank line, roadmap embeddings/crawl follow-ups dropped,
  duplicate D-009 block removed, self-closing-input lint warning fixed.
- **Checks (at merge):** lint (0 errors/0 warnings), typecheck, 371/371
  unit tests green. Known follow-up: the vitest coverage gate (90%/80%)
  is already red on `develop` for pre-existing reasons (89.5%/79.4% at
  this commit's parent) — tracked separately from this task.

## D-012 — Catalog refreshed with the user-curated model lists

- **Context:** The user supplied exact per-provider model lists; the initial
  catalog was my best-effort selection.
- **Decision (branch `feature/registry-catalog-update`):** OpenCode Go 21
  models, Z.AI narrowed to glm-5.3-flash only, OpenRouter 14 models.
  Metadata regenerated live from the provider model APIs. Review-driven
  corrections: vendor names normalized to releasing labs ('Subquadratic',
  'Meituan (LongCat)'); OpenRouter `releasedAt` now prefers the date suffix
  of `canonical_slug` over the ingestion `created` timestamp; catalog ids
  pinned by test; dedupe property (only the Muse Ember 1.1 free pair spans
  two providers) asserted on the real registry; CHANGELOG updated.
- **Review:** one round (deepseek-v4.1-flash), verdict PASS — all 35 cloud
  ids verified against the live APIs byte-for-byte, prices/contexts/dates
  match, no invented ids, dedupe merges only the intended pair.
- **Checks:** lint, typecheck, 371/371 unit tests green.

## D-013 — Separate LLM-as-a-Judge model catalog

- **Context:** The judge panel reused the general pool — the evaluator
  provider select listed every registry provider and the model select the
  full provider catalog. The user wants evaluators to come from a dedicated
  list of strong frontier models that never double as Compare candidates.
- **Decision (branch `feature/judge-model-catalog`):** New registry
  `app/config/judgeModels.ts` (`JUDGE_MODELS`, `judgeProviders`,
  `judgeModelsForProvider`, `findJudgeModel`), deliberately independent of
  `providers.ts` — a test asserts no judge model id exists in the general
  pool. Entries: Z.AI `glm-5.4` (label "GLM-5.4 Max"; 1.4/4.4 per 1M, 1M ctx)
  and OpenRouter `google/gemini-4-neon`, `google/gemini-4-carbon`,
  `openai/gpt-6.3-astra`, `anthropic/claude-fable-5.2`,
  `anthropic/claude-opus-5.5` — ids, prices, contexts and dates pulled live
  from the provider model APIs (OpenRouter canonical_slug date convention
  per D-012). The user-specified `glm-5.4#max` suffix is not a valid model
  code on the coding endpoint (live probe: error 1211 "Unknown Model";
  plain `glm-5.4` passes model validation) — user confirmed
  `glm-5.4` + "GLM-5.4 Max" label. Default judge config derives from the
  first catalog entry (zai/glm-5.4); the judge panel lists only providers
  that have judge models; judge calls pass the pre-resolved catalog entry
  into `runSlotStream` (new `options.model`) so `judgeCostUsd` doesn't zero
  out for judge-only models. Both judge providers are cloud providers —
  air-gapped installs no longer have an offline judge (documented in
  README/CHANGELOG).
- **Review:** one round (deepseek-v4.1-flash), verdict FAIL on P1-1 — the
  `glm-5.4#max` id is rejected by the live API (user then chose `glm-5.4`).
  Also fixed: P2-1 — `sanitizeJudge` reset the whole config on a stale pair,
  wiping user rubrics/scale/enabled on this migration; it now re-points only
  the (provider, model) pair and keeps the rest (full reset stays the
  last-resort fallback). P3 hygiene: panel binds the provider select to a
  validated provider, `onProviderChange` falls back to `''` instead of the
  previous provider's model, default-config fallback no longer points at a
  general-pool id, judge defaults are pinned by literal in tests, panel
  provider-switch interaction tested, and a candidate-cost test guards the
  `options.model` hoist against leaking onto candidate runs. Runner-test
  fixtures intentionally keep general-pool ids to cover the documented
  `findJudgeModel ?? findModel` fallback.
- **Checks (at merge):** lint, typecheck, 386/386 unit tests green.

## D-014 — Tagged user message: <rules> and <data> blocks

- **Context:** The composed user message sent to models was
  `user prompt + blank line + User Data` — nothing structurally separated
  instructions from data. The user asked for the User Prompt content inside
  `<rules></rules>` and the User Data content inside `<data></data>`.
- **Decision (branch `feature/tagged-user-message`):** `composeUserMessage`
  (the single composition point — Run, bulk rows, tool follow-ups, the
  judge "## Input / question" section and code-export snippets all consume
  it) now emits `<rules>\n…\n</rules>` for the interpolated User Prompt and
  `<data>\n…\n</data>` for the interpolated User Data, joined by a blank
  line. Blank (whitespace-only) sections are dropped entirely, so a
  data-only message is possible and an empty prompt no longer leaves a
  stray `\n\n` prefix (behavior change vs D-009); kept content stays
  byte-faithful (trim is used only for the emptiness check — indentation in
  non-blank content survives). The tags are formatting for the model, not a
  trust boundary: interpolated values (imported dataset cells included)
  are inserted verbatim and stay untrusted. Raw fields stay untouched
  everywhere they are stored/exported (`.prompt` files, saved prompts,
  history, editor diffs) — only the wire composition is tagged.
- **Review:** one round (deepseek-v4.1-flash), verdict PASS, 5×P3 — all
  fixed: trim no longer alters non-blank content (+ indented-prompt test),
  stale getter JSDoc updated (raw getters documented as untagged pieces),
  judge-input and export-dialog tag assertions added, "formatting, not a
  trust boundary" note added to D-014/CHANGELOG/variables.ts, and the
  contradictory "appended to the user message" wording in the Unreleased
  User Data bullet aligned with the tagged composition.
- **Checks (at merge):** lint, typecheck, 386/386 unit tests green (also
  under the offline deny-all-fetch proof).

## D-015 — Worktree bootstrap script for parallel agent work

- **Context:** Agent tasks run in git worktrees (one per task), but a fresh
  worktree misses the `.gitignore`d pieces: `node_modules`, `.env`. The main
  checkout keeps its own dev server, `:3000` is occupied by another project's
  container (D-002), and parallel worktrees must not share Vite/Nuxt caches.
- **Decision (branch `feat/worktree-bootstrap`):** `scripts/worktree.sh`
  (Linux; git ≥ 2.31, `setsid`, `curl`) — idempotent bootstrap and dev-server
  control (`up`/`setup`/`dev`/`stop`/`status`), run from inside the worktree
  (any subdirectory — the script chdirs to the worktree root). Deps:
  `npm ci --prefer-offline` only when the `package-lock.json` sha256 changes
  (marker `node_modules/.lockfile-sha`); chosen over symlinking the main
  checkout's `node_modules`, which would share Vite optimize caches across
  concurrent dev servers. `.env` is copied once per worktree from the main
  checkout (user choice: independent copies, not a symlink); fallback
  `.env.example`. Node >= 24 enforced via nvm (`WORKBENCH_NODE_VERSION`
  overrides, per D-002). Dev ports: deterministic per worktree — sha256 of
  the worktree path picks the starting offset in 3100–3999, probing wraps
  within the range for a free port. The server starts with `--strictPort`
  (review finding P1-1: nuxi otherwise silently moves a busy port to its own
  3000–3100 fallback) and readiness is declared only on an exact HTTP 200
  cross-checked against `.nuxt/nuxt.lock` (the lock pid must belong to our
  process group — review P1-2). Runtime info (`pid`/`port`/`url`) in
  `logs/dev-server.json`, startup log appended to `logs/dev-server.log`
  (`logs/` is already gitignored); all `dev` failure paths and `stop` clean
  the runtime record and terminate the group, so no orphan holds the port
  (review P2-2/P2-3). `stop`/`dev` signal a group only when a member runs
  with CWD inside this worktree — a stale record with a reused pid can never
  kill a foreign process (review P1-3). Playwright browsers stay in the
  shared OS cache (D-003). Project-level bootstrap rules documented in a new
  project `AGENTS.md`.

## D-016 — Language and AGENTS.md style rules

- **Context:** User mandate after D-015 landed: unify the project language
  and keep agent instructions lean.
- **Decision:** All project content is English. `AGENTS.md` stays brief and
  minimally sufficient — every rule must carry weight, no duplication of
  machine-local detail (that belongs to `DECISIONS.md`). Both rules are
  stated at the top of `AGENTS.md` itself.

## D-017 — Z.AI "Insufficient balance / no resource package" (429, code 1113) is a key-account problem, not an endpoint bug

- **Context:** A GLM-5.3-Flash compare run failed with Z.AI error
  `1113` "Insufficient balance or no resource package. Please recharge."
  (HTTP 429, ~1.7 s, Out 0 — rejection at the billing stage). Hypothesis was
  that the request went to the wrong endpoint. Live probes with the `.env`
  key disproved it: the registry `baseUrl`
  `https://api.z.ai/api/coding/paas/v4` (used verbatim by
  `buildProviderRequest`; the Nitro proxy never rewrites URLs) and the
  general `https://api.z.ai/api/paas/v4` return identical 429/1113 for both
  `glm-5.3-flash` and `glm-5.3`; an end-to-end POST to `/api/stream`
  reproduces the exact card error. Empty or garbage bearer tokens get a
  distinct `401 "token expired or incorrect"`, so the `.env` key
  authenticates fine. An OpenCode Go probe (bearer + `x-opencode-session`)
  returns 200, ruling out provider mis-resolution and proving the request
  machinery works. The running dev server's bundle was verified to carry the
  current `.env` key (sha256 fingerprint match; define inlined via
  `vite/dist/client/env.mjs`).
- **Decision:** No code change — the registry endpoint, model id, `envKey`
  mapping and model→provider auto-resolution all work as designed. The
  failure is account-side: the `ZAI_API_KEY` in `.env` is a valid Z.AI
  platform key, but its account has no resource package bound — i.e. it is
  not the key issued under the active GLM Coding Plan subscription (judge
  calls via Z.AI in D-013 would fail the same way). Remedy is user-side:
  put the coding-plan key into `.env` (worktree copies are independent per
  D-015) and restart the dev server so the build-time define bakes it
  (D-006). If Z.AI then rejects `glm-5.3-flash` with a model-level
  error, switch the registry model id to `glm-5.3` — both ids passed auth
  identically in these probes. Diagnosis noted in `CHANGELOG.md`.

## D-018 — Qwen3.8 Flash, Qwen3.7 Plus and Iceman Contributor dropped from the model catalog

- **Context:** User decisions, not negotiable: remove `qwen3.8-flash` and
  `qwen3.7-plus` from the list of available models; during the review
  round the same request added `iceman-contributor-free`.
- **Decision (branch `feat/remove-qwen-models`):** Deleted exactly those
  three entries from the OpenCode Go block in `app/config/providers.ts`;
  `qwen4-max` and every other model stay untouched. The OpenCode Go
  catalog went from 21 to 18 models and the whole registry from 38 to 35
  (Z.AI 1, OpenCode Go 18, OpenRouter 14, Ollama static fallback 2). No
  dangling references: the only other mentions were the id-pinning test
  in `tests/providers.test.ts` (updated) and the unreleased
  "21 OpenCode Go models" count in `CHANGELOG.md` — the refresh bullet
  keeps its own moment's 21, removals are noted by a separate Changed
  bullet. The dedupe test is unaffected — the only cross-provider pair
  remains Muse Ember 1.1. Persisted slots pointing at removed ids rebind
  on the next load: `sanitizeSlots` resets them to the default Z.AI slot,
  and the air-gapped path remaps the cloud slots onto the local Ollama
  model (`useProviderStore.sanitizeSlots`) — no migration, per the
  existing contract.

## D-019 — Slot temperature and prompt-cache share shown on responses

- **Context:** Comparing a model with itself needs the temperature that
  was actually sent (slots may override the global default, D-010), and
  cache-hit visibility was requested for providers that report prompt
  cache tokens.
- **Decision (branch `feat/response-temperature-cache`):** `ModelResponse`
  carries the resolved `temperature` (clamped by `resolveGenerationParams`
  — the same value `buildProviderRequest` sends; recorded by
  `runSlotStream` on the store response, optional field so pre-existing
  history renders untouched). `streamClient.readStream` normalizes
  provider usage into a `ProviderPromptCache` via `extractPromptCache`
  and reports it through a new optional `onUsage` callback;
  `StreamMetrics` gains `cachedTokens` (absolute cache-hit count) and
  `promptTokens` (the provider's real prompt tokens). Both usage shapes
  are accepted — current Z.AI docs show the OpenAI-style
  `usage.prompt_tokens_details.cached_tokens`, while the legacy
  `usage.prompt_cache_hit_tokens` is checked first and wins when both
  appear (still accepted for older payloads); Ollama/LM Studio have no cache
  semantics → no cache fields, chip stays hidden. OpenAI-compatible
  requests now send `stream_options: { include_usage: true }`
  (previously nothing parsed usage at all, so nothing regressed;
  providers without support are expected to ignore the option).
  ResponseCard renders `T {{ value }}` when temperature is known and
  `Cache {{ percent }}%` whenever the provider reported the cache field —
  including an explicit `Cache 0%`, which Z.AI sends for uncached
  prompts. The percent is approximate:
  `min(100, round(cachedTokens / denominator * 100))` with the
  provider's `promptTokens` as the denominator when reported and the
  workbench-estimated `inputTokens` as fallback (the estimate can
  undercount, hence the 100% clamp); the `title` tooltip shows the same
  `cachedTokens/denominator` absolute. History persists the fields
  through the existing whole-state persistence, and the backup scrubber
  carries/clamps them (`scrubResponse`, `scrubMetrics`); legacy backups
  and `.prompt` files are unchanged.
- **Non-goals:** cost math stays flat-rate — cached tokens do not feed
  the cost calculation (registry prices are flat per 1M; implementing
  discounted cache pricing is a known limitation, not done here). The
  provider's `promptTokens` never replaces the estimated `inputTokens`
  for In/Out/cost aggregation — it only sharpens the cache-share
  denominator. Judge calls flow through the same `runSlotStream` path
  (default temperature) but render nowhere.

## D-020 — GigaChat 4 models via Cloud.ru Evolution provider

- **Context:** User request to add both GigaChat 4 models. Data source:
  the user's local opencode configuration
  (`~/.config/opencode/opencode.jsonc`, provider `cloudru` — Cloud.ru
  Evolution Foundation Models), verified by the user on 2026-12-09:
  OpenAI-compatible endpoint
  `https://foundation-models.api.cloud.ru/v1`, Bearer auth.
- **Decision (branch `feat/gigachat-cloudru`):** New registry provider
  `cloudru` ("Cloud.ru Evolution", openai-compatible, bearer,
  `CLOUDRU_API_KEY` env key), placed after `openrouter` and before
  `lmstudio`, with two models: `GigaChat/GigaChat-4-708B-A41`
  (GigaChat 4 708B A41, free, 1M context) and
  `GigaChat/GigaChat-4-37B-A3` (GigaChat 4 37B A3, 0.54/2.22 per 1M,
  262k context), vendor `Sber (GigaChat)`. Catalog after: 37 models
  (zai 1, opencodego 18, openrouter 14, cloudru 2, ollama static
  fallback 2). The dedupe invariant holds — GigaChat labels are unique,
  Muse Ember 1.1 remains the only cross-provider pair. Keys still ride
  the build-time `__PROVIDER_KEYS__` define: `nuxt.config.ts` derives it
  from the registry automatically; `vitest.config.ts` injects a test
  key so `isProviderConfigured` works in unit tests.
- **Known backend limitations (documented, not worked around here):**
  both models stream reasoning in the `delta.reasoning` field — the
  workbench stream parser reads only `delta.content`/`delta.tool_calls`,
  so reasoning tokens are silently skipped and the final answer renders
  as usual (no reasoning transcript on the card or in the chips).
  The 708B backend ignores `max_tokens` (only `max_completion_tokens`
  takes effect), so the workbench max-tokens limit does not apply to it;
  37B behaviour is unconfirmed. The request format (`max_tokens`) is
  intentionally unchanged in this task.
- **Non-goals:** surfacing the reasoning streams the parser skips —
  support for `delta.reasoning` in `extractTextChunk` (today it reads
  only `delta.content`/`delta.tool_calls`, so GigaChat reasoning never
  reaches the card) is possible future work, separate task. Also out of
  scope: reasoning-control options (`reasoning_effort`,
  `chat_template_kwargs`) and the `max_completion_tokens` fallback.

## D-022 — Per-slot retry for failed responses

- **Context:** Provider calls occasionally fail; the user wants to
  re-send the request for that one model without re-running the whole
  compare set.
- **Decision (branch `feat/slot-retry`):** ResponseCard shows a
  `RefreshCw` icon next to the status badge only while
  `response.status === 'error'`; clicking emits `retry` (slot id)
  through ComparisonGrid to the page, which calls the new
  `useCompareRunner.retrySlot`. Semantics: exactly the failed slot
  re-streams once, against the interpolated prompts **as they are at
  retry time** (not a snapshot of the original run); guards refuse to
  run when a global run is in flight (`isRunning`), when the slot
  status is not `error`, or when the slot/response is unknown — the
  icon is disabled while running. The slot resets to a fresh response
  through the same `createEmptyResponse` init path `runAll` uses (full
  object swap — nothing from the failed attempt survives), then follows
  the `continueWithTool` flow: `runSlotStream` →
  `markInFlightAsCancelled` → assertion re-evaluation for that slot.
  The stream call is guarded by try/catch/finally: a throw before
  `onError` (e.g. request gating) marks the slot `error` again and
  always releases `isRunning`, so the retry icon stays available.
  Retry reuses the global `isRunning` flag (the inherited
  `continueWithTool` pattern) — running a retry while `runAll` is in
  flight is not supported by design, and vice versa.
- **Non-goals:** the judge verdict is not re-computed on retry (the
  failed card may end up done-without-judge until a full re-run);
  history entries are never rewritten — the retry updates the live grid
  only, and the stored history entry still reflects the original run;
  bulk dataset rows have no retry.

## D-023 — Labeled text files attached to User Data

- **Context:** The User Data block needed a way to bring in longer
  reference material: the user attaches text/Markdown files and gives
  each one a label; the label becomes a tag wrapping the file content
  as a top-level section of the composed user message — a sibling of
  the `<rules>` and `<data>` blocks (D-014 composition).
- **Decision (branch `feat/attach-user-data-files`):** The store holds
  `attachedFiles: { id, name, label, content }[]` with `addFiles`,
  `updateFileLabel`, `removeFile`, `clearFiles`. Labels sanitize to
  `[A-Za-z0-9_.-]` (everything else → `-`; a label left without a single
  ASCII alphanumeric — e.g. a Cyrillic-only name — falls back to `file-N`) —
  de-duplicated against the set, with the built-in tag names `rules`/`data`
  reserved for the built-in sections (a file colliding with them suffixes
  as `data-2`); the default label is
  the file name without its extension. `composeUserMessage` gained an
  optional 4th parameter — legacy 3-arg calls are byte-identical. File
  content is embedded **verbatim as its own top-level `<label>` section**
  (no trimming, no interpolation — `{{var}}` in a file stays `{{var}}`);
  files never join the variable pool. Section order: `<rules>` →
  `<data>` (only when the User Data text is non-empty) → file sections
  in attachment order. Files render even when the User Data text is
  empty; with no files and empty data the output is unchanged to the
  byte. The picker
  accepts `.txt`/`.md` (`text/plain`, `text/markdown`), multiple files;
  a file larger than **512 KB** (`MAX_ATTACHED_FILE_BYTES`) or empty is
  rejected with an inline warning (no `alert()`). The files flow into
  Run/bulk/judge/code exports through the single composition point
  (`interpolatedUserMessage`), and the token estimate counts them
  (`estimateTokens` runs over the composed message). Persistence: saved
  prompts, revisions and history entries carry `attachedFiles`; the
  load paths restore them; records without the field load as `[]`.
  Backups carry files through the scrubber (string-typed fields only,
  label re-sanitized with a `file-N` fallback, malformed rows dropped,
  per-file and total size caps re-applied, labels de-duplicated).
  Bulk runs compose through the same `composeUserMessage`, so attached
  files reach bulk rows and the bulk judge input too. Limits: one file
  ≤ 512 KB, the whole attached set ≤ 2 MB of content (constants in
  `app/lib/attachedFiles.ts`); type is validated by extension
  (.txt/.md/.markdown) or MIME (text/plain, text/markdown) — the
  accept attribute is only a browser hint. Known limitation: history
  persists responses wholesale into localStorage with no write-failure
  handling around `setItem`; the total cap exists as mitigation, but a
  full quota error path is out of scope.
- **Non-goals:** the `.prompt` file format is not extended (saved
  `.prompt` files neither store nor restore attachments, and importing
  one replaces the whole prompt context — attachments drop); attached
  files are not part of the variable pool; binary formats are not
  supported.

## D-021 — Muse Spark 1.3 and 1.2 Contributor dropped from the model catalog

- **Context:** User decision, not negotiable: remove
  `muse-spark-1.3-contributor` and `muse-spark-1.2-contributor` from the
  list of available models.
- **Decision (branch `feat/remove-muse-spark`):** Deleted exactly those
  two entries from the OpenCode Go block in `app/config/providers.ts`;
  every other model stays untouched. The OpenCode Go catalog went from
  18 to 16 models and the whole registry from 37 to 35 (Z.AI 1,
  OpenCode Go 16, Cloud.ru Evolution 2, OpenRouter 14, Ollama static
  fallback 2). No dangling references: the only other mentions were the
  id-pinning test in `tests/providers.test.ts` (updated) and the
  unreleased removal bullet in `CHANGELOG.md` (extended). The dedupe
  test is unaffected — the only cross-provider pair remains
  Muse Ember 1.1. Persisted slots pointing at the removed ids rebind on
  the next load: `sanitizeSlots` resets them to the default Z.AI slot,
  and the air-gapped path remaps the cloud slots onto the local Ollama
  model — no migration, per the existing contract.
