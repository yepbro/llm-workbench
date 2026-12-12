# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- User message composition: the User Prompt is sent inside `<rules>…</rules>` and the User Data inside `<data>…</data>` (blank/whitespace-only sections are dropped) — applies to Compare runs, bulk dataset rows, tool follow-ups, the judge input and code-export snippets; `.prompt` files and saved prompts keep storing the raw fields. The tags are formatting for the model, not a trust boundary — interpolated (e.g. imported dataset) content stays untrusted
- Provider catalog refreshed: 21 OpenCode Go models, Z.AI narrowed to GLM-5.3-Flash, 14 curated OpenRouter models (prices, context lengths and release dates pulled live from the provider model APIs)
- Removed Qwen3.8 Flash, Qwen3.7 Plus, Iceman Contributor (free) and Muse Spark 1.3/1.2 Contributor from the OpenCode Go catalog at user request; persisted slots pointing at removed model ids rebind on the next load — `sanitizeSlots` resets them to the default Z.AI slot (GLM-5.3-Flash), and in air-gapped mode cloud slots are then remapped onto the local Ollama model

### Added
- Attached files under User Data: pick text/Markdown files (≤512 KB each, 2 MB total; validated by extension or MIME), give each a label, and each file rides as its own top-level section alongside `<rules>`/`<data>` in the user message on every path (Run, bulk, judge, exports) — byte-faithful, never interpolated, labels de-duplicated automatically; files persist with saved prompts, revisions, history and JSON backups (legacy records without the field load clean; the `.prompt` format is unchanged and importing one replaces the attachments)
- Per-slot retry: a reload icon next to the error badge on a response card re-sends the request for that model only, against the prompts as they are at retry time (error slots only, disabled while a run is in flight; the judge verdict is not re-computed and stored history keeps the original run)
- Cloud.ru Evolution provider (bearer, `CLOUDRU_API_KEY`) with both GigaChat 4 models: the free-of-charge GigaChat 4 708B A41 (1M context) and the pay-per-token GigaChat 4 37B A3 (262k context, $0.54/$2.22 per 1M); backend quirks documented in DECISIONS.md D-020 — reasoning streams are not rendered on response cards and the 708B model ignores `max_tokens`
- Response cards show the temperature actually sent with the request (`T 0.7` chip — the resolved slot override or Generation default) and the prompt-cache hit share (`Cache 87%` chip, absolute count in the tooltip) whenever the provider reports it: current Z.AI docs use the OpenAI-style `prompt_tokens_details.cached_tokens` (the legacy explicit `prompt_cache_hit_tokens` field takes precedence when present) surfaced via `stream_options.include_usage`; the percent is clamped at 100% and divides by the provider's real prompt tokens when reported, falling back to the workbench estimate; an explicit `Cache 0%` shows as-is; providers without cache semantics (Ollama, LM Studio) keep the chip hidden, legacy history without the new fields renders unchanged, and cache hits do not alter flat-rate cost math
- Separate LLM-as-a-Judge model catalog: the evaluator now picks from a dedicated curated list (`app/config/judgeModels.ts`) — Z.AI `glm-5.4` (GLM-5.4 Max) plus five OpenRouter judges (Gemini 4 Neon/Carbon, GPT-6.3 Astra, Claude Fable 5.2, Claude Opus 5.5) — instead of the general Compare pool; judge defaults and sanitization derive from that catalog, and judge-call cost resolves from it too. Both judge providers are cloud providers, so judging needs a provider key (see `.env`) — air-gapped installs no longer have an offline judge
- Per-slot temperature: a compact input next to each selected model (empty = inherit); the Generation card value becomes the default for slots without their own temperature
- **User Data** block under the User Prompt editor: a third prompt field sharing the same `{{variable}}` pool, sent inside the `<data>` block of the user message on Run; round-trips through saved prompts, revisions, history and `.prompt` files (`## User Data` section)
- Model-first Compare selector: one vendor-grouped model catalog (groups alphabetical, dated models newest-first, undated after them in reverse alphabetical order); picking a model auto-resolves the provider, and the provider field is readonly when only one provider offers the model
- Issue self-assign via `/assign` / `/unassign` comments so fork contributors can claim work without Write access
- Workflow `issue-in-progress.yml`: when a PR/branch links an issue, label `status: In Progress` and assign the author

### Fixed
- Diagnosed the Z.AI "Insufficient balance or no resource package" (HTTP 429, code 1113) error on GLM-5.3-Flash compare runs: the request already targets the coding endpoint (`api.z.ai/api/coding/paas/v4`) with a correctly injected key — the failure is account-side (the `.env` `ZAI_API_KEY` is not bound to the GLM Coding Plan resource package). Fix is user-side: replace the key with the coding-plan key in `.env` and restart the dev server; no code change (see DECISIONS.md D-017)
- `issue-in-progress.yml`: treat label/assign as best-effort so fork PRs do not fail the check when `GITHUB_TOKEN` lacks issues write

## [1.0.0] - 2026-09-21

First **stable major** release of LLM Workbench: local-first Compare with MCP tools, RAG, LLM-as-a-Judge, production-shaped SDK exports, and OpenSSF Gold-oriented quality gates.

### Highlights
- **MCP client** — HTTP/SSE in the browser, stdio via Nitro, live tools on Compare
- **RAG playground** — TXT/MD/PDF ingest, local or Ollama embeddings, top-K prompt injection
- **LLM-as-a-Judge** — evaluator model + rubrics with aggregates and export fields
- **SDK export** — official TypeScript clients, Vercel AI SDK, and LangChain (TS/Python)
- **Assurance** — OpenSSF Silver/Gold docs, coverage ≥90% statements / ≥80% branches, offline unit proof

### Added
- Export official TypeScript SDKs, Vercel AI SDK, and LangChain (TS/Python) snippets from Compare ([#111](https://github.com/ale94lko/llm-workbench/issues/111))
- In-browser RAG playground: upload TXT/MD/PDF, local or Ollama embeddings, top-K retrieval and prompt injection on Compare ([#110](https://github.com/ale94lko/llm-workbench/issues/110))
- LLM-as-a-Judge: optional evaluator model, rubrics, Compare + bulk scoring, aggregates, and CSV/JSON export fields ([#109](https://github.com/ale94lko/llm-workbench/issues/109))
- MCP client: Settings server manager, HTTP/SSE in the browser, stdio via Nitro + `@modelcontextprotocol/sdk`, live tool execution on Compare ([#108](https://github.com/ale94lko/llm-workbench/issues/108))
- Offline unit proof: stub inventory in `docs/dev-notes.md`, deny-all `fetch` guard, and `npm run test:offline` (Linux `unshare` network namespace in CI) ([#93](https://github.com/ale94lko/llm-workbench/issues/93))
- OpenSSF Gold evidence: SPDX/copyright headers, two-person review, 2FA policy, small tasks, dated security review, reproducible-build notes, and coverage floors ≥90% statements / ≥80% branches
- OpenSSF Silver project docs: governance, roadmap, architecture, assurance case, hardening, accessibility, achievements, and evidence map
- English i18n catalog (`app/i18n/en.ts`) with skip-to-content and `html lang="en"`
- CSP and related security headers in `nuxt.config.ts`
- Signed-release process (`git tag -s`) documented in `docs/releasing.md`
- Hotspot unit tests for `sessionStore`, exporters (all providers), provider-store edges, streamClient failures, and History UI ([#71](https://github.com/ale94lko/llm-workbench/issues/71))
- Optional Sentry browser error tracking via `NUXT_PUBLIC_SENTRY_DSN` ([#69](https://github.com/ale94lko/llm-workbench/issues/69))
- Documented that Vitest coverage thresholds fail CI (`perFile: false` + ci.yml comment) ([#68](https://github.com/ale94lko/llm-workbench/issues/68))
- CI `fresh` job gates `npm run verify:fresh`; Docker Compose boot docs aligned ([#67](https://github.com/ale94lko/llm-workbench/issues/67))
- Sustained paired feature+test history guidance (`docs/maintenance.md` + PR checklist) ([#66](https://github.com/ale94lko/llm-workbench/issues/66))
- Stream API malformed-input tests and contributor note for POST boundary validation ([#59](https://github.com/ale94lko/llm-workbench/issues/59))

### Changed
- Lower CI `npm audit` gate from `--audit-level=high` to `--audit-level=moderate` ([#91](https://github.com/ale94lko/llm-workbench/issues/91))
- Raised Vitest coverage gates to lines/functions/statements ≥90% and branches ≥80% for OpenSSF Gold
- Raised Vitest coverage gates to lines/functions/statements ≥80% and branches ≥65% for OpenSSF Silver (`test_statement_coverage80`)
- Pin GitHub Actions to commit SHAs; add OpenSSF Scorecard and DCO CI jobs (CodeQL stays on GitHub default setup)
- Upgrade Code of Conduct to Contributor Covenant 2.1 at the repository root
- Revert to MIT License to meet OpenSSF Best Practices FLOSS requirements
- Add OpenSSF Best Practices badge to README
- Audited transitive deps: `npm dedupe` on the lockfile; kept `@emnapi/*` direct pins (required for Linux `npm ci` / Oxide lock sync) ([#70](https://github.com/ale94lko/llm-workbench/issues/70))

## [0.2.0] - 2026-09-17

Second tagged milestone: Compare power tools, vault UX, local discovery, CI/docs hardening, and file-size refactors.

### Changed
- Split oversized `useCodeExporter` into `app/lib/exporters/*` and extract Compare run orchestration into `useCompareRunner` so both stay under ~500 LOC ([#57](https://github.com/ale94lko/llm-workbench/issues/57))
- Pages deploy waits on successful CI for `main` instead of re-running the quality gate; Vitest uses shared-thread pool; branch coverage threshold ≥50% ([#29](https://github.com/ale94lko/llm-workbench/issues/29))
- Rename repository and product branding from `llm-playground-os` / LLM Playground OS to **`llm-workbench` / LLM Workbench** (avoids demo/template naming for buyers and Pages base path `/llm-workbench/`)

### Fixed
- Abort mid-stream marks slots as cancelled and skips misleading history entries ([#27](https://github.com/ale94lko/llm-workbench/issues/27))
- Stop persisting the vault AES CryptoKey in `localStorage`; session-only key + cold-start unlock ([#21](https://github.com/ale94lko/llm-workbench/issues/21))
- Derive vault AES keys as extractable so session/persisted key storage can export them ([#20](https://github.com/ale94lko/llm-workbench/issues/20))

### Removed
- Unused direct dependency `class-variance-authority` ([#11](https://github.com/ale94lko/llm-workbench/issues/11))

### Added
- Documented release cadence and maintainer cut steps ([#60](https://github.com/ale94lko/llm-workbench/issues/60))
- Merge requirements in CONTRIBUTING (required `quality` + `commitlint`, optional smoke) ([#58](https://github.com/ale94lko/llm-workbench/issues/58))
- Fresh-clone verify script (`npm run verify:fresh`) and clean-install notes ([#56](https://github.com/ale94lko/llm-workbench/issues/56))
- Mock tool/function results for multi-turn Compare follows ([#33](https://github.com/ale94lko/llm-workbench/issues/33))
- One-click local LLM discovery (Ollama + LM Studio) and air-gapped mode ([#34](https://github.com/ale94lko/llm-workbench/issues/34))
- Declarative response assertions with PASS/FAIL badges on Compare and History ([#31](https://github.com/ale94lko/llm-workbench/issues/31))
- Structured JSON preview (Raw / Structured tabs) on Compare response cards ([#32](https://github.com/ale94lko/llm-workbench/issues/32))
- Optional Playwright smoke E2E on static `generate` output (nightly / non-blocking) ([#30](https://github.com/ale94lko/llm-workbench/issues/30))
- Settings UI to change the vault master password; `clearSessionCryptoKey` used on password rotation ([#28](https://github.com/ale94lko/llm-workbench/issues/28))
- Broader Vitest coverage for prompt store history edges, History/Compare UI paths, and `useLLMStream` routing ([#26](https://github.com/ale94lko/llm-workbench/issues/26))
- Side-by-side / unified response diff for completed Compare runs (lightweight line LCS) ([#25](https://github.com/ale94lko/llm-workbench/issues/25))
- Export/import history and saved prompts as versioned JSON (merge or replace, no API keys) ([#24](https://github.com/ale94lko/llm-workbench/issues/24))
- Discover local Ollama models via `/api/tags` with Refresh control and static fallback ([#23](https://github.com/ale94lko/llm-workbench/issues/23))
- Per-run temperature and max tokens controls on Compare, wired through providers and code export ([#22](https://github.com/ale94lko/llm-workbench/issues/22))
- Bulk CSV/JSON dataset runs on Compare with column→variable mapping, capped results table, and export ([#35](https://github.com/ale94lko/llm-workbench/issues/35))
- Git-friendly `.prompt` Markdown export/import with YAML frontmatter, prompt revision diffs, and secret stripping ([#36](https://github.com/ale94lko/llm-workbench/issues/36))
- Weekly `npm outdated` freshness workflow (non-failing summary + artifact) ([#11](https://github.com/ale94lko/llm-workbench/issues/11))
- Unit tests for Nitro `/api/stream`, `/api/health`, and `/api/metrics` handlers ([#19](https://github.com/ale94lko/llm-workbench/issues/19))
- Unit tests for `useSecurityStore` and crypto session persistence helpers ([#20](https://github.com/ale94lko/llm-workbench/issues/20))

## [0.1.0] - 2026-09-16

First tagged milestone after env onboarding docs, Vue coverage, typed stream errors, and contributor process.

### Changed
- Switch from MIT to a source-available license with an AI-training restriction
- Document optional provider API keys in `.env.example` and the README env table ([#8](https://github.com/ale94lko/llm-workbench/issues/8))
- Raise Vitest coverage thresholds to 60% for lines, functions, and statements ([#9](https://github.com/ale94lko/llm-workbench/issues/9))
- Stream client `onError` callbacks now receive typed `StreamError` values instead of raw strings ([#10](https://github.com/ale94lko/llm-workbench/issues/10))
- `NUXT_DEVTOOLS=false` actually disables DevTools (previously only `0` was treated as off)

### Added
- Conventional Commits requirement, feature+test pairing guidance, and commitlint on pull requests ([#12](https://github.com/ale94lko/llm-workbench/issues/12))
- Typed `StreamError` helper with log-safe serialization ([#10](https://github.com/ale94lko/llm-workbench/issues/10))
- Vue page/component tests for the playground run path, metrics page, and `LatencyTimeline` ([#9](https://github.com/ale94lko/llm-workbench/issues/9))
- ESLint (`@nuxt/eslint`) and `nuxt typecheck` gates on every push and pull request
- Dedicated CI workflow with `npm audit --audit-level=high`, lint, typecheck, and coverage
- Vitest coverage report (`npm run test:coverage`) with a 60% line/function/statement threshold
- Unit tests for `useProviderStore`, `usePromptStore`, `streamClient`, request validation, and structured logging
- `/api/health` and `/api/metrics` endpoints for Node/Docker deployments
- Structured JSON logger with secret redaction and a client error-tracking plugin
- Input validation for stream proxy and browser-direct requests
- Docker image, `docker-compose.yml`, and a Dev Container for one-command startup
- `.env.example` documenting `NUXT_APP_BASE_URL`, `NUXT_DEVTOOLS`, and optional provider API keys
- Dependabot weekly updates for npm and GitHub Actions
- Root `CONTRIBUTING.md`

### Security
- Code exporter now emits environment-variable placeholders (`process.env.*`, `os.environ[...]`, `$VAR`, `getenv(...)`) instead of interpolating API keys into snippets
- Stream/client failures use typed `StreamError` with log-safe serialization; logger redaction documented in the README ([#10](https://github.com/ale94lko/llm-workbench/issues/10))

[Unreleased]: https://github.com/ale94lko/llm-workbench/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/ale94lko/llm-workbench/releases/tag/v1.0.0
[0.2.0]: https://github.com/ale94lko/llm-workbench/releases/tag/v0.2.0
[0.1.0]: https://github.com/ale94lko/llm-workbench/releases/tag/v0.1.0
