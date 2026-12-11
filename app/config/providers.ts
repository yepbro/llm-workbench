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
      { id: 'glm-5.3-flashx', label: 'GLM-5.3-FlashX', vendor: 'Z.AI', inputCostPer1M: 0.37, outputCostPer1M: 1.25, contextLength: 1_000_000 },
      { id: 'glm-5.3', label: 'GLM-5.3', vendor: 'Z.AI', inputCostPer1M: 1.4, outputCostPer1M: 4.4, contextLength: 1_000_000, releasedAt: '2026-08-14' },
      { id: 'glm-5.4', label: 'GLM-5.4', vendor: 'Z.AI', inputCostPer1M: 1.4, outputCostPer1M: 4.4, contextLength: 1_000_000, releasedAt: '2026-12-03' },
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
      { id: 'subq-savant-1.4-free', label: 'SubQ Savant 1.4 (free)', vendor: 'SubQuantum', inputCostPer1M: 0, outputCostPer1M: 0, contextLength: 4_194_304, releasedAt: '2026-12-06' },
      { id: 'hy4-flash', label: 'Hy4 Flash', vendor: 'Tencent', inputCostPer1M: 0.07, outputCostPer1M: 0.281, contextLength: 1_048_576, releasedAt: '2026-11-30' },
      { id: 'mimo-v2.6-flash', label: 'MiMo-V2.6-Flash', vendor: 'Xiaomi (MiMo)', inputCostPer1M: 0.14, outputCostPer1M: 0.28, contextLength: 1_048_576, releasedAt: '2026-09-22' },
      { id: 'qwen3.8-flash', label: 'Qwen3.8 Flash', vendor: 'Alibaba (Qwen)', inputCostPer1M: 0.15, outputCostPer1M: 0.47, contextLength: 1_000_000, releasedAt: '2026-08-26' },
      { id: 'glm-5.3-flash', label: 'GLM-5.3-Flash', vendor: 'Z.AI', inputCostPer1M: 0.15, outputCostPer1M: 0.5, contextLength: 1_000_000, releasedAt: '2026-08-26' },
      { id: 'gpt-6-luna', label: 'GPT-6 Luna', vendor: 'OpenAI', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_050_000, releasedAt: '2026-09-22' },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', vendor: 'Anthropic', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_000_000, releasedAt: '2026-10-07' },
      { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', vendor: 'DeepSeek', inputCostPer1M: 0.15, outputCostPer1M: 0.6, contextLength: 1_000_000, releasedAt: '2026-10-17' },
      { id: 'minimax-m3.1-flash', label: 'MiniMax M3.1 Flash', vendor: 'MiniMax', inputCostPer1M: 0.15, outputCostPer1M: 0.6, contextLength: 1_000_000, releasedAt: '2026-10-19' },
      { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro', vendor: 'DeepSeek', inputCostPer1M: 0.66, outputCostPer1M: 1.98, contextLength: 1_000_000, releasedAt: '2026-04-24' },
      { id: 'glm-5.3', label: 'GLM-5.3', vendor: 'Z.AI', inputCostPer1M: 1.4, outputCostPer1M: 4.4, contextLength: 1_000_000, releasedAt: '2026-08-14' },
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
      { id: 'qwen/qwen3.7-flash', label: 'Qwen3.7 Flash', vendor: 'Alibaba (Qwen)', inputCostPer1M: 0.03, outputCostPer1M: 0.13, contextLength: 1_000_000, releasedAt: '2026-07-27' },
      { id: 'deepseek/deepseek-v4.1-flash-1017', label: 'DeepSeek V4.1 Flash', vendor: 'DeepSeek', inputCostPer1M: 0.045, outputCostPer1M: 0.25, contextLength: 1_048_576, releasedAt: '2026-10-17' },
      { id: 'openai/gpt-5-nano', label: 'GPT-5 Nano', vendor: 'OpenAI', inputCostPer1M: 0.05, outputCostPer1M: 0.4, contextLength: 400_000, releasedAt: '2025-08-07' },
      { id: 'z-ai/glm-5.3-flash', label: 'GLM-5.3-Flash', vendor: 'Z.AI', inputCostPer1M: 0.105, outputCostPer1M: 0.34, contextLength: 1_048_576, releasedAt: '2026-08-26' },
      { id: 'google/gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite', vendor: 'Google', inputCostPer1M: 0.1, outputCostPer1M: 0.4, contextLength: 1_048_576, releasedAt: '2025-07-22' },
      { id: 'anthropic/claude-haiku-5.5', label: 'Claude Haiku 5.5', vendor: 'Anthropic', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_000_000, releasedAt: '2026-10-07' },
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
