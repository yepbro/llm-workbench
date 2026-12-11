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
 * client bundle via Nuxt public runtime config at build time — fine for a
 * local-first personal tool, never publish a build made with real keys.
 */

export type ProviderKind = 'openai-compatible' | 'ollama'

export interface ModelConfig {
  /** Model ID as sent to the provider API. */
  id: string
  label: string
  /** USD per 1M input tokens, for metrics display only. */
  inputCostPer1M: number
  /** USD per 1M output tokens, for metrics display only. */
  outputCostPer1M: number
  contextLength?: number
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
      { id: 'glm-5.3-flash', label: 'GLM-5.3-Flash', inputCostPer1M: 0.15, outputCostPer1M: 0.5, contextLength: 1_000_000 },
      { id: 'glm-5.3-flashx', label: 'GLM-5.3-FlashX', inputCostPer1M: 0.37, outputCostPer1M: 1.25, contextLength: 1_000_000 },
      { id: 'glm-5.3', label: 'GLM-5.3', inputCostPer1M: 1.4, outputCostPer1M: 4.4, contextLength: 1_000_000 },
      { id: 'glm-5.4', label: 'GLM-5.4', inputCostPer1M: 1.4, outputCostPer1M: 4.4, contextLength: 1_000_000 },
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
      { id: 'subq-savant-1.4-free', label: 'SubQ Savant 1.4 (free)', inputCostPer1M: 0, outputCostPer1M: 0, contextLength: 4_194_304 },
      { id: 'hy4-flash', label: 'Hy4 Flash', inputCostPer1M: 0.07, outputCostPer1M: 0.281, contextLength: 1_048_576 },
      { id: 'mimo-v2.6-flash', label: 'MiMo-V2.6-Flash', inputCostPer1M: 0.14, outputCostPer1M: 0.28, contextLength: 1_048_576 },
      { id: 'qwen3.8-flash', label: 'Qwen3.8 Flash', inputCostPer1M: 0.15, outputCostPer1M: 0.47, contextLength: 1_000_000 },
      { id: 'glm-5.3-flash', label: 'GLM-5.3-Flash', inputCostPer1M: 0.15, outputCostPer1M: 0.5, contextLength: 1_000_000 },
      { id: 'gpt-6-luna', label: 'GPT-6 Luna', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_050_000 },
      { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_000_000 },
      { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', inputCostPer1M: 0.15, outputCostPer1M: 0.6, contextLength: 1_000_000 },
      { id: 'minimax-m3.1-flash', label: 'MiniMax M3.1 Flash', inputCostPer1M: 0.15, outputCostPer1M: 0.6, contextLength: 1_000_000 },
      { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro', inputCostPer1M: 0.66, outputCostPer1M: 1.98, contextLength: 1_000_000 },
      { id: 'glm-5.3', label: 'GLM-5.3', inputCostPer1M: 1.4, outputCostPer1M: 4.4, contextLength: 1_000_000 },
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
      { id: 'qwen/qwen3.7-flash', label: 'Qwen3.7 Flash', inputCostPer1M: 0.03, outputCostPer1M: 0.13, contextLength: 1_000_000 },
      { id: 'deepseek/deepseek-v4.1-flash-1017', label: 'DeepSeek V4.1 Flash 1017', inputCostPer1M: 0.045, outputCostPer1M: 0.25, contextLength: 1_048_576 },
      { id: 'openai/gpt-5-nano', label: 'GPT-5 Nano', inputCostPer1M: 0.05, outputCostPer1M: 0.4, contextLength: 400_000 },
      { id: 'z-ai/glm-5.3-flash', label: 'GLM-5.3-Flash', inputCostPer1M: 0.105, outputCostPer1M: 0.34, contextLength: 1_048_576 },
      { id: 'google/gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite', inputCostPer1M: 0.1, outputCostPer1M: 0.4, contextLength: 1_048_576 },
      { id: 'anthropic/claude-haiku-5.5', label: 'Claude Haiku 5.5', inputCostPer1M: 0.1, outputCostPer1M: 0.5, contextLength: 1_000_000 },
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
      { id: 'llama3.2', label: 'Llama 3.2 (Ollama)', inputCostPer1M: 0, outputCostPer1M: 0 },
      { id: 'mistral', label: 'Mistral (Ollama)', inputCostPer1M: 0, outputCostPer1M: 0 },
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
