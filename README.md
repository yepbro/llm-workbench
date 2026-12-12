# <img src="public/favicon.svg" width="32" height="32" alt="" /> LLM Workbench

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/ale94lko/llm-workbench?display_name=tag&sort=semver)](https://github.com/ale94lko/llm-workbench/releases/latest)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/14694/badge)](https://www.bestpractices.dev/projects/14694)
[![Health Score](https://github.com/ale94lko/llm-workbench/blob/output/badge.svg)](https://github.com/ale94lko/repo-health-score)
[![Nuxt](https://img.shields.io/badge/Nuxt-4-00DC82?logo=nuxt.js&logoColor=white)](https://nuxt.com)
[![Vue](https://img.shields.io/badge/Vue-3-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org)

Source-available **multi-LLM workbench** for developers (**v1.0**). Design prompts with dynamic variables, run them in parallel against up to 8 models, and compare responses with real-time metrics — all **local-first** in your browser.

**Live app:** [https://ale94lko.github.io/llm-workbench/](https://ale94lko.github.io/llm-workbench/)

## Screenshots

### Compare — run models in parallel

![Workbench with prompt variables and model selection](docs/screenshots/playground.png)

Write system and user prompts with `{{variables}}`, pick up to 8 models, and run them side-by-side.

### Metrics — charts and detailed comparison

![Metrics dashboard with latency, TTFT, cost charts and comparison table](docs/screenshots/metrics.png)

Track latency, TTFT, tokens, and cost. Toggle between **Latest run** and **Historical avg**, with a latency timeline across executions.

### History — past runs and saved prompts

![History page with past prompt executions](docs/screenshots/history.png)

Browse previous comparisons and reload any run back into the workbench.

### Settings — local endpoints and MCP servers

![Settings page with provider endpoints and MCP servers](docs/screenshots/settings.png)

Local provider endpoints (Ollama, LM Studio), air-gapped mode, and the stream proxy URL.

## Features

- **Local provider registry** — providers and models live in one committed file (`app/config/providers.ts`): Z.AI (GLM Coding Plan), OpenCode Go, OpenRouter, Cloud.ru Evolution (GigaChat), Ollama, and LM Studio; adding a provider is a ~10-line entry
- **Local-first API keys** — keys come from `.env` at build time (gitignored); nothing is entered in the UI
- **Parallel execution** — Compare up to 8 models side-by-side in a responsive grid
- **Variable engine** — Use `{{variable_name}}` syntax with auto-generated input fields
- **Real-time metrics** — Latency, TTFT, token counts, and estimated cost per model
- **Metrics dashboard** — Bar charts, latency timeline, and detailed comparison table
- **Code exporter** — Fetch, official TypeScript SDKs, Vercel AI SDK, LangChain, cURL, and PHP (env placeholders only)
- **`.prompt` files** — Export and import Git-friendly Markdown with YAML frontmatter (no API keys)
- **Prompt version diff** — Highlight drift between the editor and a saved or history version
- **History & library** — Save prompts with versioning and browse past executions
- **MCP tools** — Connect HTTP, SSE, or local stdio Model Context Protocol servers and run live tools from Compare (stdio needs Node/Docker)
- **LLM-as-a-Judge** — Optional evaluator model + rubrics on Compare and bulk dataset runs; scores stay local. The evaluator has its own curated model catalog (`app/config/judgeModels.ts`), independent of the Compare pool; both judge providers are cloud providers, so judging needs a provider key in `.env`
- **SDK export** — Official TypeScript clients, Vercel AI SDK, and LangChain snippets (plus existing fetch/cURL/PHP)
- **Mobile-friendly** — Hamburger navigation menu on small screens

## Quick Start

```bash
git clone https://github.com/ale94lko/llm-workbench.git
cd llm-workbench
cp .env.example .env
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`.env.example` documents the supported variables:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `NUXT_APP_BASE_URL` | `/` | Public path prefix. GitHub Pages uses `/llm-workbench/`. |
| `NUXT_DEVTOOLS` | `false` | Enable Nuxt DevTools. Set `true` locally if you want the overlay. |
| `CI` | _(unset)_ | Set automatically by GitHub Actions. Signals non-interactive CI to Node/Vitest/Playwright. Leave unset locally. |
| `BASE` | _(unset)_ | CI-only base commit value used by the DCO check. Leave unset locally. |
| `HEAD` | _(unset)_ | CI-only head commit value used by the DCO check. Leave unset locally. |
| `GITHUB_ACTIONS` | _(unset)_ | Set automatically by GitHub Actions for CI-only behavior. Leave unset locally. |
| `HOST` | `0.0.0.0` (Compose) | Bind address for the Nitro server in Docker. Documented commented in `.env.example`; Compose/Dockerfile set it. |
| `PORT` | `3000` (Compose) | Listen port for the Nitro server in Docker. Documented commented in `.env.example`; Compose/Dockerfile set it. |
| `NODE_ENV` | _(unset locally)_ | Docker sets `production`. Leave unset for `npm run dev`. |
| `NUXT_PUBLIC_SENTRY_DSN` | _(empty)_ | Optional. Sentry DSN for production browser and Nitro server error tracking. Leave empty to disable remote tracking. |
| `ZAI_API_KEY` | _(empty)_ | Z.AI GLM Coding Plan key ([z.ai](https://z.ai)). Coding-plan keys are separate from the standard model API keys. |
| `OPENCODE_API_KEY` | _(empty)_ | OpenCode Go personal API key ([opencode.ai/console](https://opencode.ai/console)). |
| `OPENROUTER_API_KEY` | _(empty)_ | OpenRouter key ([openrouter.ai/keys](https://openrouter.ai/keys)). |
| `CLOUDRU_API_KEY` | _(empty)_ | Cloud.ru Evolution key for GigaChat models ([Cloud.ru Evolution](https://foundation-models.cloud.ru/)). |

Provider keys are baked into the client bundle at build time from `.env`
(gitignored). This is intentional for a local-first personal tool: never
publish a build made with real keys. Local providers (Ollama, LM Studio)
need no keys.
### Docker (one command)

Copy env defaults (provider keys stay empty — not required for boot):

```bash
cp .env.example .env
docker compose up --build
```

Compose sets `NUXT_APP_BASE_URL=/`, `NUXT_DEVTOOLS=false`, `HOST=0.0.0.0`, and `PORT=3000`. The production server listens on [http://localhost:3000](http://localhost:3000) and exposes:

- `GET /api/health` — liveness (also used by the image `HEALTHCHECK`)
- `GET /api/metrics` — process uptime and stream counters
- `POST /api/stream` — LLM stream proxy (no CORS)

Smoke check after boot:

```bash
curl -fsS http://localhost:3000/api/health
```

Optional local Ollama:

```bash
docker compose --profile ollama up --build
```

CI also gates a clean-machine install via the `fresh` job (`npm run verify:fresh`) and this Compose boot via the `docker-smoke` job (`.env.example` → `.env`, `/api/health`). See [docs/dev-notes.md](docs/dev-notes.md).

### Configure providers

1. Add your API keys to `.env` (`ZAI_API_KEY`, `OPENCODE_API_KEY`, `OPENROUTER_API_KEY`, `CLOUDRU_API_KEY`)
2. Restart `npm run dev` (or rebuild) so the keys are baked into the bundle
3. Pick providers/models on the **Compare** page — the list comes from `app/config/providers.ts`
4. Write your prompt with optional `{{variables}}`
5. Click **Run All**

To add a provider or model, append an entry to `app/config/providers.ts`
(base URL, auth kind, env key; models with `vendor`, costs, optional
`releasedAt: 'YYYY-MM-DD'`). The Compare selector, stream request builder,
validator, cost calculator, and code exporters all derive from that list —
no other edits needed.

> **Ollama tip:** Install [Ollama](https://ollama.com) and run `ollama pull llama3.2` — no API key needed. On Compare, use **Refresh Ollama** to load models from `{OLLAMA_URL}/api/tags` (falls back to the built-in list if the daemon is unreachable). For browser access, set `OLLAMA_ORIGINS=*` if required.

> **OpenCode Go tip:** the workbench sends a stable `x-opencode-session` header per run and an identifying `User-Agent`, as required by OpenCode Go. The header travels on every path; the identifying `User-Agent` is guaranteed on the dev/proxy path (browsers override it on direct `fetch`).

## Streaming architecture

The app is a **static SPA** (`ssr: false`) designed to run on GitHub Pages without a backend.

| Environment | How streaming works |
| :--- | :--- |
| **Production** (static hosting) | Calls LLM provider APIs **directly from the browser** |
| **Local dev** (`npm run dev`) | Uses the Nitro proxy at `/api/stream` (all providers, no CORS issues) |
| **Custom proxy** (optional) | Set **Stream proxy URL** in Settings to forward requests to your own server |

### Provider notes for browser deployment

| Provider | Browser support |
| :--- | :--- |
| **OpenRouter** | Works out of the box |
| **Z.AI** | OpenAI-compatible endpoint; enable direct browser access or use the dev proxy if CORS blocks it |
| **OpenCode Go** | Works — sends the required `x-opencode-session` header |
| **Cloud.ru Evolution** | OpenAI-compatible endpoint; enable direct browser access or use the dev proxy if CORS blocks it |
| **Ollama** | Local only — requires a running Ollama instance on your machine |
| **LM Studio** | Local only — requires the LM Studio server with CORS enabled |

## Deploy

### GitHub Pages (recommended)

The repo deploys via GitHub Actions after **CI** succeeds on `main` (deploy does not re-run lint/tests on that path).

1. Go to **Settings → Pages → Build and deployment**
2. Set **Source** to **GitHub Actions**
3. Push to `main` — `ci.yml` runs the quality gate and uploads the `pages-site` artifact; on success, `deploy-pages.yml` publishes that artifact (no privileged rebuild from `workflow_run` checkout)

See [CONTRIBUTING.md](CONTRIBUTING.md) for the CI ↔ deploy relationship.

The site is published at:

```text
https://<username>.github.io/<repo-name>/
```

For this repo: [https://ale94lko.github.io/llm-workbench/](https://ale94lko.github.io/llm-workbench/)

Build locally:

```bash
NUXT_APP_BASE_URL=/llm-workbench/ npm run generate
npx serve .output/public
```

### Vercel / Node hosting

For a Node-hosted deployment with the `/api/stream` proxy (useful if a provider blocks browser CORS), deploy to a platform with a Node server (Vercel, Netlify, etc.):

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/ale94lko/llm-workbench)

```bash
npm run build
```

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Framework | Nuxt 4 (Vue 3 Composition API, SPA mode) |
| Styling | Tailwind CSS v4 |
| State | Pinia + pinia-plugin-persistedstate |
| Icons | Lucide Vue |
| Streaming | Browser-direct (prod) + Nitro proxy (dev) |
| Tests | Vitest + coverage (`@vitest/coverage-v8`) |
| Lint | ESLint via `@nuxt/eslint` |
| Observability | Structured JSON logs, `/api/health`, `/api/metrics` |

## Project Structure

```text
app/
├── components/
│   ├── ui/              # Base UI components
│   ├── playground/      # Prompt editor, model selector, response cards
│   ├── metrics/         # Bar charts and latency timeline
│   ├── settings/        # Local endpoints, air-gapped mode, MCP servers
│   └── layout/          # Header with desktop nav + mobile menu
├── composables/         # LLM streaming, cost calculator, code exporter, i18n
├── config/              # Provider registry (single source of truth for providers/models)
├── i18n/                # English message catalog (localization-ready)
├── lib/                 # Errors, metrics, stream providers, provider keys, logger, validation
├── pages/               # Compare, history, metrics, settings
├── stores/              # Provider & prompt state (persisted)
└── plugins/             # Provider storage migration + client error tracking
server/api/              # Stream proxy, health, and metrics (local dev / Node / Docker)
docs/
├── architecture.md  # High-level design and trust boundaries
├── assurance-case.md
├── roadmap.md
└── screenshots/     # README example images
```

## Development

```bash
cp .env.example .env
npm run dev          # Start dev server (uses /api/stream proxy)
npm run build        # Production build (Node server)
npm run generate     # Static export for GitHub Pages
npm run lint         # ESLint
npm run typecheck    # vue-tsc via Nuxt
npm test             # Run unit tests
npm run test:coverage
npm run verify:fresh # Clean install → build → coverage (also CI `fresh` job)
npm run test:watch   # Watch mode
docker compose up --build
curl -fsS http://localhost:3000/api/health
```

## Security

API keys are **not** stored in the browser. They are read from `.env`
(gitignored) at build time and baked into the client bundle
(`__PROVIDER_KEYS__` define in `nuxt.config.ts`). This is a deliberate
trade-off for a local-first personal tool:

- Never publish a build made with real keys.
- Keep `.env` out of any commit or screenshot (it is already in `.gitignore`).

The **code exporter** never embeds keys. Generated fetch, official SDK,
Vercel AI SDK, LangChain, cURL, and PHP snippets read credentials from the
environment (`process.env.ZAI_API_KEY`, `os.environ['ZAI_API_KEY']`,
`$OPENCODE_API_KEY`, `getenv('OPENROUTER_API_KEY')`).

Client and stream failures use a typed `StreamError` (`app/lib/errors.ts`). Before anything is written by the structured logger (`app/lib/logger.ts`), sensitive fields (`apiKey`, `authorization`, `password`, `secret`, `token`, …) are redacted, and `StreamError.toLogFields()` only serializes safe summaries (never raw `cause` objects).

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md), [GOVERNANCE.md](GOVERNANCE.md), and the [Code of Conduct](CODE_OF_CONDUCT.md). Open an issue first to discuss what you'd like to change.

Project docs: [architecture](docs/architecture.md), [roadmap](docs/roadmap.md), [security assurance case](docs/assurance-case.md), [OpenSSF Silver](docs/openssf-silver.md), [OpenSSF Gold](docs/openssf-gold.md).

1. Fork the repo
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Run `npm run lint`, `npm run typecheck`, and `npm test`
4. Commit your changes in small, focused commits (tests with the feature)
5. Push and open a Pull Request

## License

**llm-workbench** is released under the [MIT License](LICENSE).
