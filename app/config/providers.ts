// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

/**
 * Local provider registry — the single source of truth for providers and models.
 *
 * Add a provider or model by appending an entry here. The model selector,
 * request builder, stream validator, cost calculator and exporters all derive
 * from this list — no other place needs editing.
 *
 * API keys are NOT stored here. Each cloud provider references an env variable
 * (`envKey`) that lives in `.env` (gitignored). Values are injected into the
 * client bundle via the `__PROVIDER_KEYS__` define at build time — fine for a
 * local-first personal tool, never publish a build made with real keys.
 */

export type ProviderKind = 'openai-compatible' | 'ollama'

export interface ModelConfig {
  /** Model ID as sent to the provider API. */
  id: string
  label: string
  /** Lab/company that released the model; groups the Compare selector. */
  vendor: string
  /** USD per 1M input tokens, for metrics display only. */
  inputCostPer1M: number
  /** USD per 1M output tokens, for metrics display only. */
  outputCostPer1M: number
  contextLength?: number
  /** Release date (YYYY-MM-DD) when known — newest models sort first. */
  releasedAt?: string
}

export interface ProviderConfig {
  id: string
  label: string
  kind: ProviderKind
  /** Base URL; request paths are appended by the request builder. */
  baseUrl: string
  auth: 'bearer' | 'none'
  /** Env variable holding the API key; `null` for keyless/local providers. */
  envKey: string | null
  /** Static headers sent with every request to this provider. */
  extraHeaders?: Record<string, string>
  /**
   * Providers like OpenCode Go require a stable per-conversation session
   * header; when set, the workbench sends `<header>: <generated session id>`
   * on every request of a compare run.
   */
  sessionHeader?: string
  /**
   * Local providers expose their model list through discovery
   * (`useLocalDiscoveryStore`) instead of a static catalog.
   */
  localDiscovery?: boolean
  models: readonly ModelConfig[]
}

export const PROVIDERS = [
  {
    id: 'zai',
    label: 'Z.AI (GLM Coding Plan)',
    kind: 'openai-compatible',
    baseUrl: 'https://api.z.ai/api/coding/paas/v4',
    auth: 'bearer',
    envKey: 'ZAI_API_KEY',
    models: [
      { id: 'glm-5.3-flash', label: 'GLM-5.3-Flash', vendor: 'Z.AI', inputCostPer1M: 0.15, outputCostPer1M: 0.5, contextLength: 1_000_000, releasedAt: '2026-08-26' },
    ],
  },
  {
    id: 'opencodego',
    label: 'OpenCode Go',
    kind: 'openai-compatible',
    baseUrl: 'https://opencode.ai/inference/go/openai/v1',
    auth: 'bearer',
    envKey: 'OPENCODE_API_KEY',
    extraHeaders: { 'User-Agent': 'llm-workbench/1.0' },
    sessionHeader: 'x-opencode-session',
    models: [
      { id: 'subq-savant-1.4-free', label: 'SubQ Savant 1.4 (free)', vendor: 'Subquadratic', inputCostPer1M: 0, outputCostPer1M: 0, contextLength: 4_194_304, releasedAt: '2026-12-06' },
      { id: 'muse-ember-1.1-free', label: 'Muse Ember 1.1 (free)', vendor: 'Meta', inputCostPer1M: 0, outputCostPer1M: 0, contextLength: 1_048_576, releasedAt: '2026-12-09' },
      { id: 'beam-contributor', label: 'Beam Contributor (free)', vendor: 'Reflection', inputCostPer1M: 0, outputCostPer1M: 0, contextLength: 1_048_576, releasedAt: '2026-12-01' },
      { id: 'hy4-flash', label: 'Hy4 Flash', vendor: 'Tencent', inputCostPer1M: 0.07, outputCostPer1M: 0.281, contextLength: 1_048_576, releasedAt: '2026-11-30' },
      { id: 'muse-spark-1.3-contributor', label: 'Muse Spark 1.3 Contributor', vendor: 'Meta', inputCostPer1M: 0.1, outputCostPer1M: 0.2, contextLength: 1_048_576, releasedAt: '2026-09-02' },
      { id: 'muse-spark-1.2-contributor', label: 'Muse Spark 1.2 Contributor', vendor: 'Meta', inputCostPer1M: 0.1, outputCostPer1M: 0.2, contextLength: 1_048_576, releasedAt: '2026-08-05' },
      { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash 1017', vendor: 'DeepSeek', inputCostPer1M: 0.15, outputCostPer1M: 0.6, contextLength: 1_000_000, releasedAt: '2026-10-17' },
      { id: 'mimo-v2.6-flash', label: 'MiMo-V2.6-Flash', vendor: 'Xiaomi (MiMo)', inputCostPer1M: 0.14, outputCostPer1M: 0.28, contextLength: 1_048_576, releasedAt: '2026-09-22' },
      { id: 'longcat-2.5', label: 'LongCat-2.5', vendor: 'Meituan (LongCat)', inputCostPer1M: 0.3, outputCostPer1M: 1.2, contextLength: 1_000_000, releasedAt: '2026-11-02' },
      { id: 'gpt-6-luna', label: 'GPT-6 Luna', vendor: 'OpenAI', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_050_000, releasedAt: '2026-09-22' },
      { id: 'minimax-m3.1-flash', label: 'MiniMax M3.1 Flash', vendor: 'MiniMax', inputCostPer1M: 0.15, outputCostPer1M: 0.6, contextLength: 1_000_000, releasedAt: '2026-10-19' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', vendor: 'Anthropic', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_000_000, releasedAt: '2026-10-07' },
      { id: 'mimo-v2.6-pro', label: 'MiMo-V2.6-Pro', vendor: 'Xiaomi (MiMo)', inputCostPer1M: 0.435, outputCostPer1M: 0.87, contextLength: 1_048_576, releasedAt: '2026-09-22' },
      { id: 'minimax-m3', label: 'MiniMax-M3', vendor: 'MiniMax', inputCostPer1M: 0.3, outputCostPer1M: 1.2, contextLength: 1_000_000, releasedAt: '2026-06-01' },
      { id: 'step-5', label: 'Step 5', vendor: 'StepFun', inputCostPer1M: 1, outputCostPer1M: 2.7, contextLength: 1_000_000, releasedAt: '2026-12-01' },
      { id: 'minimax-m4', label: 'MiniMax M4', vendor: 'MiniMax', inputCostPer1M: 0.8, outputCostPer1M: 3.1, contextLength: 1_000_000, releasedAt: '2026-12-03' },
      { id: 'qwen4-max', label: 'Qwen4 Max', vendor: 'Alibaba (Qwen)', inputCostPer1M: 1.5, outputCostPer1M: 4.5, contextLength: 1_000_000, releasedAt: '2026-11-16' },
      { id: 'grok-4.7', label: 'Grok 4.7', vendor: 'xAI', inputCostPer1M: 2, outputCostPer1M: 6, contextLength: 500_000, releasedAt: '2026-09-21' },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    kind: 'openai-compatible',
    baseUrl: 'https://openrouter.ai/api/v1',
    auth: 'bearer',
    envKey: 'OPENROUTER_API_KEY',
    extraHeaders: { 'X-Title': 'LLM Workbench' },
    models: [
      { id: 'meta/muse-ember-1.1:free', label: 'Muse Ember 1.1 (free)', vendor: 'Meta', inputCostPer1M: 0, outputCostPer1M: 0, contextLength: 1_048_576, releasedAt: '2026-12-08' },
      { id: 'amazon/ergo-1.0', label: 'Ergo 1.0', vendor: 'Amazon', inputCostPer1M: 1, outputCostPer1M: 3, contextLength: 1_048_576, releasedAt: '2026-12-01' },
      { id: 'google/gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', vendor: 'Google', inputCostPer1M: 1.5, outputCostPer1M: 7.5, contextLength: 1_048_576, releasedAt: '2026-11-12' },
      { id: 'google/gemini-3.8-flash', label: 'Gemini 3.8 Flash', vendor: 'Google', inputCostPer1M: 0.825, outputCostPer1M: 4.125, contextLength: 1_048_576, releasedAt: '2026-09-02' },
      { id: 'inclusionai/ling-3.2-air', label: 'Ling 3.2 Air', vendor: 'InclusionAI (Ling)', inputCostPer1M: 0.5, outputCostPer1M: 1, contextLength: 262_144, releasedAt: '2026-11-25' },
      { id: 'upstage/solar-pro-4-contributor', label: 'Solar Pro 4 Contributor', vendor: 'Upstage', inputCostPer1M: 0.09, outputCostPer1M: 0.36, contextLength: 524_288, releasedAt: '2026-11-25' },
      { id: 'meta/muse-ember', label: 'Muse Ember', vendor: 'Meta', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_048_576, releasedAt: '2026-11-09' },
      { id: 'upstage/solar-mini-4-5', label: 'Solar Mini 4.5', vendor: 'Upstage', inputCostPer1M: 0.01, outputCostPer1M: 0.04, contextLength: 524_288, releasedAt: '2026-11-25' },
      { id: 'xiaomi/mimo-v2.6-flash-mopd', label: 'MiMo-V2.6-Flash MoPD', vendor: 'Xiaomi (MiMo)', inputCostPer1M: 0.5, outputCostPer1M: 1, contextLength: 1_048_576, releasedAt: '2026-09-27' },
      { id: 'thinkingmachines/inkling-2-mini', label: 'Inkling 2 Mini', vendor: 'Thinking Machines', inputCostPer1M: 0.06, outputCostPer1M: 0.24, contextLength: 1_048_576, releasedAt: '2026-11-20' },
      { id: 'inclusionai/ling-3.2-flash', label: 'Ling 3.2 Flash', vendor: 'InclusionAI (Ling)', inputCostPer1M: 0.3, outputCostPer1M: 0.9, contextLength: 262_144, releasedAt: '2026-11-13' },
      { id: 'baidu/ernie-5.5-flash-preview', label: 'ERNIE 5.5 Flash Preview', vendor: 'Baidu (ERNIE)', inputCostPer1M: 0.28, outputCostPer1M: 1.13, contextLength: 1_024_000, releasedAt: '2026-11-10' },
      { id: 'thinkingmachines/inkling-2-small', label: 'Inkling 2 Small', vendor: 'Thinking Machines', inputCostPer1M: 0.15, outputCostPer1M: 0.5, contextLength: 1_048_576, releasedAt: '2026-11-07' },
      { id: 'tencent/hy4', label: 'Hy4', vendor: 'Tencent', inputCostPer1M: 0.417, outputCostPer1M: 1.2505, contextLength: 1_048_576, releasedAt: '2026-11-04' },
    ],
  },
  {
    // Cloud.ru Evolution Foundation Models (GigaChat). Backend quirks (see
    // DECISIONS.md D-020): reasoning streams in `delta.reasoning` (not
    // rendered by the workbench parser) and the 708B model ignores
    // `max_tokens` — only `max_completion_tokens` takes effect.
    id: 'cloudru',
    label: 'Cloud.ru Evolution',
    kind: 'openai-compatible',
    baseUrl: 'https://foundation-models.api.cloud.ru/v1',
    auth: 'bearer',
    envKey: 'CLOUDRU_API_KEY',
    models: [
      { id: 'GigaChat/GigaChat-4-708B-A41', label: 'GigaChat 4 708B A41', vendor: 'Sber (GigaChat)', inputCostPer1M: 0, outputCostPer1M: 0, contextLength: 1_000_000, releasedAt: '2026-11-26' },
      { id: 'GigaChat/GigaChat-4-37B-A3', label: 'GigaChat 4 37B A3', vendor: 'Sber (GigaChat)', inputCostPer1M: 0.54, outputCostPer1M: 2.22, contextLength: 262_144, releasedAt: '2026-11-26' },
    ],
  },
  {
    id: 'lmstudio',
    label: 'LM Studio',
    kind: 'openai-compatible',
    baseUrl: 'http://localhost:1234/v1',
    auth: 'bearer',
    envKey: null,
    localDiscovery: true,
    models: [],
  },
  {
    id: 'ollama',
    label: 'Ollama',
    kind: 'ollama',
    baseUrl: 'http://localhost:11434',
    auth: 'none',
    envKey: null,
    localDiscovery: true,
    // Static fallback when discovery cannot reach the daemon; live /api/tags
    // results override these.
    models: [
      { id: 'llama3.2', label: 'Llama 3.2 (Ollama)', vendor: 'Ollama', inputCostPer1M: 0, outputCostPer1M: 0 },
      { id: 'mistral', label: 'Mistral (Ollama)', vendor: 'Ollama', inputCostPer1M: 0, outputCostPer1M: 0 },
    ],
  },
] as const satisfies readonly ProviderConfig[]

/** Provider id union derived from the registry — stays in sync automatically. */
export type ProviderId = (typeof PROVIDERS)[number]['id']

export const PROVIDER_IDS = PROVIDERS.map(p => p.id)

/** Flat model catalog across all providers (static entries only). */
export const ALL_MODELS: ModelConfig[] = PROVIDERS.flatMap((p): ModelConfig[] => [...p.models])

export function getProvider(id: string): ProviderConfig | undefined {
  return PROVIDERS.find(p => p.id === id)
}

export function modelsForProvider(id: string): readonly ModelConfig[] {
  return getProvider(id)?.models ?? []
}

/**
 * Look up a model by id. When a provider id is given, only that provider's
 * catalog is searched; otherwise the first match across all providers wins.
 */
export function findModel(modelId: string, providerId?: string): ModelConfig | undefined {
  if (providerId) return modelsForProvider(providerId).find(m => m.id === modelId)
  return ALL_MODELS.find(m => m.id === modelId)
}
