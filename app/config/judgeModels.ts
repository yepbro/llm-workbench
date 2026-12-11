// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

/**
 * Separate LLM-as-a-Judge catalog — deliberately independent from the general
 * model pool in `providers.ts`. The evaluator prefers strong frontier models
 * that are not picked as Compare candidates, so the judge selector lists only
 * the entries below instead of the whole provider catalog.
 *
 * Requests still go through the provider registry (`PROVIDERS`): a
 * `providerId` here must exist there, and API keys come from the same env
 * variables. Add an evaluator by appending to the provider's list — the
 * judge panel, defaults and sanitization all derive from this list.
 */

import type { ModelConfig, ProviderId } from './providers'

export interface JudgeProviderCatalog {
  providerId: ProviderId
  models: readonly ModelConfig[]
}

export const JUDGE_MODELS: readonly JudgeProviderCatalog[] = [
  {
    providerId: 'zai',
    models: [
      // API id is the plain glm-5.4 — the user-facing "#max" suffix is not a
      // valid model code on the coding endpoint (live probe: error 1211),
      // so the max tier is expressed in the label only.
      { id: 'glm-5.4', label: 'GLM-5.4 Max', vendor: 'Z.AI', inputCostPer1M: 1.4, outputCostPer1M: 4.4, contextLength: 1_000_000, releasedAt: '2026-11-23' },
    ],
  },
  {
    providerId: 'openrouter',
    models: [
      { id: 'google/gemini-4-neon', label: 'Gemini 4 Neon', vendor: 'Google', inputCostPer1M: 3, outputCostPer1M: 15, contextLength: 1_048_576, releasedAt: '2026-11-18' },
      { id: 'google/gemini-4-carbon', label: 'Gemini 4 Carbon', vendor: 'Google', inputCostPer1M: 4, outputCostPer1M: 20, contextLength: 1_048_576, releasedAt: '2026-11-10' },
      { id: 'openai/gpt-6.3-astra', label: 'GPT-6.3 Astra', vendor: 'OpenAI', inputCostPer1M: 8, outputCostPer1M: 40, contextLength: 1_050_000, releasedAt: '2026-12-11' },
      { id: 'anthropic/claude-fable-5.2', label: 'Claude Fable 5.2', vendor: 'Anthropic', inputCostPer1M: 8, outputCostPer1M: 40, contextLength: 1_000_000, releasedAt: '2026-11-09' },
      { id: 'anthropic/claude-opus-5.5', label: 'Claude Opus 5.5', vendor: 'Anthropic', inputCostPer1M: 4, outputCostPer1M: 20, contextLength: 1_000_000, releasedAt: '2026-09-21' },
    ],
  },
] as const satisfies readonly JudgeProviderCatalog[]

/** Provider ids offering judge models, catalog order. */
export function judgeProviders(): ProviderId[] {
  return JUDGE_MODELS.map(e => e.providerId)
}

/** Judge models offered by a provider (empty when none). */
export function judgeModelsForProvider(providerId: string): readonly ModelConfig[] {
  return JUDGE_MODELS.find(e => e.providerId === providerId)?.models ?? []
}

/** Look up a judge model by (provider, model). */
export function findJudgeModel(providerId: string, modelId: string): ModelConfig | undefined {
  return judgeModelsForProvider(providerId).find(m => m.id === modelId)
}
