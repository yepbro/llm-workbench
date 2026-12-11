// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { ALL_MODELS, PROVIDER_IDS, getProvider } from '../app/config/providers'
import {
  JUDGE_MODELS,
  findJudgeModel,
  judgeModelsForProvider,
  judgeProviders,
} from '../app/config/judgeModels'
import { createDefaultJudgeConfig } from '../app/lib/judge'

describe('config/judgeModels', () => {
  it('pins the curated judge catalog per provider', () => {
    expect(judgeProviders()).toEqual(['zai', 'openrouter'])
    expect(judgeModelsForProvider('zai').map(m => m.id)).toEqual(['glm-5.4'])
    expect(judgeModelsForProvider('openrouter').map(m => m.id)).toEqual([
      'google/gemini-4-neon',
      'google/gemini-4-carbon',
      'openai/gpt-6.3-astra',
      'anthropic/claude-fable-5.2',
      'anthropic/claude-opus-5.5',
    ])
  })

  it('stays independent of the general model pool', () => {
    const poolIds = new Set(ALL_MODELS.map(m => m.id))
    for (const entry of JUDGE_MODELS) {
      for (const m of entry.models) {
        expect(poolIds.has(m.id), `${entry.providerId}/${m.id} must not be a Compare candidate`).toBe(false)
      }
    }
  })

  it('only lists registry providers, each with a non-empty catalog', () => {
    const ids = new Set(PROVIDER_IDS)
    for (const providerId of judgeProviders()) {
      expect(ids.has(providerId), providerId).toBe(true)
      expect(getProvider(providerId), providerId).toBeDefined()
      expect(judgeModelsForProvider(providerId).length, providerId).toBeGreaterThan(0)
    }
  })

  it('gives every judge model vendor, costs, context and a release date', () => {
    for (const entry of JUDGE_MODELS) {
      for (const m of entry.models) {
        expect(m.vendor, `${entry.providerId}/${m.id}`).toBeTruthy()
        expect(m.inputCostPer1M, `${entry.providerId}/${m.id}`).toBeGreaterThan(0)
        expect(m.outputCostPer1M, `${entry.providerId}/${m.id}`).toBeGreaterThan(0)
        expect(m.contextLength, `${entry.providerId}/${m.id}`).toBeGreaterThan(0)
        expect(m.releasedAt, `${entry.providerId}/${m.id} releasedAt`).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(Number.isNaN(Date.parse(m.releasedAt ?? '')), `${entry.providerId}/${m.id} releasedAt`).toBe(false)
      }
    }
  })

  it('resolves judge models and falls back to empty for unknown providers', () => {
    expect(findJudgeModel('zai', 'glm-5.4')?.label).toBe('GLM-5.4 Max')
    expect(findJudgeModel('openrouter', 'anthropic/claude-opus-5.5')?.vendor).toBe('Anthropic')
    expect(findJudgeModel('zai', 'glm-5.3-flash')).toBeUndefined()
    expect(judgeModelsForProvider('opencodego')).toEqual([])
    expect(findJudgeModel('nope', 'x')).toBeUndefined()
  })

  it('defaults the judge config to the first catalog entry', () => {
    const config = createDefaultJudgeConfig()
    expect(config.provider).toBe('zai')
    expect(config.modelId).toBe('glm-5.4')
  })
})
