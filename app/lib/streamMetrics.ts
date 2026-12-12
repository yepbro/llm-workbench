// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { StreamMetrics } from '~/types/llm'

/** Initial metrics before any tokens arrive. */
export function createInitialMetrics(inputTokens: number, costUsd: number): StreamMetrics {
  return {
    latencyMs: 0,
    ttftMs: null,
    inputTokens,
    outputTokens: 0,
    costUsd,
  }
}

/**
 * Build stream metrics from a base snapshot plus incremental updates
 * (latency, output tokens, cost, TTFT, provider-reported cache hits).
 */
export function buildMetrics(
  base: StreamMetrics,
  patch: Partial<Pick<StreamMetrics, 'latencyMs' | 'ttftMs' | 'outputTokens' | 'costUsd' | 'cachedTokens' | 'promptTokens'>> = {},
): StreamMetrics {
  return {
    ...base,
    ...patch,
  }
}

/** Provider-reported prompt-cache usage, normalized across provider shapes. */
export interface ProviderPromptCache {
  /** Absolute prompt tokens served from cache; a reported 0 is valid. */
  cachedTokens: number
  /**
   * Provider-reported real prompt tokens from the same usage object, when
   * present. Never replaces the estimated `inputTokens` (cost stays
   * flat-rate) — it only sharpens the cache-share denominator.
   */
  promptTokens?: number
}

/**
 * Normalize the prompt-cache hit count out of provider usage shapes:
 * Z.AI / GLM documents the OpenAI-style
 * `usage.prompt_tokens_details.cached_tokens` and still emits the legacy
 * `usage.prompt_cache_hit_tokens` — both are accepted (explicit count
 * first); OpenAI-compatible payloads (incl. OpenRouter) use the details
 * object. Returns undefined when the provider reports no cache semantics
 * (e.g. Ollama / LM Studio) or the cached value is not a usable count.
 * `usage.prompt_tokens` rides along as `promptTokens` when present.
 */
export function extractPromptCache(usage: unknown): ProviderPromptCache | undefined {
  if (!usage || typeof usage !== 'object') return undefined
  const fields = usage as Record<string, unknown>

  // Z.AI / GLM still emits the legacy prompt_cache_hit_tokens alongside the
  // documented OpenAI-style details object — accept either shape.
  const cachedTokens = firstUsableCount(
    fields.prompt_cache_hit_tokens,
    cachedTokensFromDetails(fields.prompt_tokens_details),
  )
  if (cachedTokens === undefined) return undefined

  return isUsableCount(fields.prompt_tokens)
    ? { cachedTokens, promptTokens: fields.prompt_tokens }
    : { cachedTokens }
}

function cachedTokensFromDetails(details: unknown): number | undefined {
  if (!details || typeof details !== 'object') return undefined
  return firstUsableCount((details as Record<string, unknown>).cached_tokens)
}

function firstUsableCount(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (isUsableCount(value)) return value
  }
  return undefined
}

function isUsableCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}
