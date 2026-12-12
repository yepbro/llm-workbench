// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { buildMetrics, createInitialMetrics, extractPromptCache } from '../app/lib/streamMetrics'

describe('streamMetrics', () => {
  it('creates initial metrics with zero latency and output', () => {
    const metrics = createInitialMetrics(42, 0.001)
    expect(metrics).toEqual({
      latencyMs: 0,
      ttftMs: null,
      inputTokens: 42,
      outputTokens: 0,
      costUsd: 0.001,
    })
  })

  it('builds metrics by patching latency, tokens, and cost', () => {
    const base = createInitialMetrics(10, 0.0001)
    const metrics = buildMetrics(base, {
      latencyMs: 250,
      outputTokens: 20,
      costUsd: 0.0005,
      ttftMs: 40,
    })
    expect(metrics).toEqual({
      latencyMs: 250,
      ttftMs: 40,
      inputTokens: 10,
      outputTokens: 20,
      costUsd: 0.0005,
    })
  })

  it('preserves base fields when patch is empty or partial', () => {
    const base = createInitialMetrics(8, 0.002)
    base.ttftMs = 15
    expect(buildMetrics(base)).toEqual(base)
    expect(buildMetrics(base, { latencyMs: 100 })).toEqual({
      ...base,
      latencyMs: 100,
    })
  })

  it('patches provider-reported cache hits onto existing metrics', () => {
    const base = createInitialMetrics(100, 0.001)
    expect(buildMetrics(base, { cachedTokens: 87, promptTokens: 120 })).toMatchObject({
      inputTokens: 100,
      cachedTokens: 87,
      promptTokens: 120,
    })
    expect(base.cachedTokens).toBeUndefined()
  })
})

describe('extractPromptCache', () => {
  it('reads the documented OpenAI-style prompt_tokens_details.cached_tokens', () => {
    expect(extractPromptCache({
      prompt_tokens: 500,
      prompt_tokens_details: { cached_tokens: 87, audio_tokens: 0 },
    })).toEqual({ cachedTokens: 87, promptTokens: 500 })
  })

  it('reads the legacy Z.AI prompt_cache_hit_tokens field', () => {
    expect(extractPromptCache({ prompt_tokens: 500, prompt_cache_hit_tokens: 384 }))
      .toEqual({ cachedTokens: 384, promptTokens: 500 })
  })

  it('prefers the explicit cache-hit count when both shapes are present', () => {
    expect(extractPromptCache({
      prompt_cache_hit_tokens: 384,
      prompt_tokens_details: { cached_tokens: 87 },
    })).toEqual({ cachedTokens: 384, promptTokens: undefined })
  })

  it('accepts an explicit zero from either shape', () => {
    expect(extractPromptCache({ prompt_cache_hit_tokens: 0 })).toEqual({ cachedTokens: 0 })
    expect(extractPromptCache({ prompt_tokens_details: { cached_tokens: 0 } })).toEqual({ cachedTokens: 0 })
  })

  it('omits promptTokens when the usage object lacks prompt_tokens', () => {
    expect(extractPromptCache({ prompt_tokens_details: { cached_tokens: 12 } }))
      .toEqual({ cachedTokens: 12, promptTokens: undefined })
    const cache = extractPromptCache({ prompt_cache_hit_tokens: 12 })
    expect(cache?.promptTokens).toBeUndefined()
  })

  it('returns undefined when the provider reports no cache semantics', () => {
    expect(extractPromptCache(undefined)).toBeUndefined()
    expect(extractPromptCache(null)).toBeUndefined()
    expect(extractPromptCache('usage')).toBeUndefined()
    // prompt_tokens alone is not a cache signal — no chip without cache fields.
    expect(extractPromptCache({ prompt_tokens: 10, completion_tokens: 2 })).toBeUndefined()
    expect(extractPromptCache({ prompt_tokens_details: null })).toBeUndefined()
    expect(extractPromptCache({})).toBeUndefined()
  })

  it('ignores malformed cache values instead of trusting them', () => {
    expect(extractPromptCache({ prompt_cache_hit_tokens: -5 })).toBeUndefined()
    expect(extractPromptCache({ prompt_cache_hit_tokens: Number.NaN })).toBeUndefined()
    expect(extractPromptCache({ prompt_cache_hit_tokens: Number.POSITIVE_INFINITY })).toBeUndefined()
    expect(extractPromptCache({ prompt_cache_hit_tokens: '12' })).toBeUndefined()
    // A usable cache count survives alongside a malformed prompt_tokens.
    expect(extractPromptCache({ prompt_tokens: 'oops', prompt_cache_hit_tokens: 5 }))
      .toEqual({ cachedTokens: 5, promptTokens: undefined })
  })
})
