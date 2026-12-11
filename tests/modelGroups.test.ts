// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { buildModelGroups } from '../app/lib/modelGroups'
import type { ProviderId } from '../app/types/llm'

const order: ProviderId[] = ['zai', 'opencodego', 'openrouter', 'lmstudio', 'ollama']

function modelsByProvider() {
  return {
    zai: [
      { id: 'glm-5.3-flash', label: 'GLM-5.3-Flash', vendor: 'Z.AI', inputCostPer1M: 0.15, outputCostPer1M: 0.5, releasedAt: '2026-08-26' },
      { id: 'glm-5.4', label: 'GLM-5.4', vendor: 'Z.AI', inputCostPer1M: 1.4, outputCostPer1M: 4.4, releasedAt: '2026-12-03' },
      { id: 'glm-5.3-flashx', label: 'GLM-5.3-FlashX', vendor: 'Z.AI', inputCostPer1M: 0.37, outputCostPer1M: 1.25 },
    ],
    opencodego: [
      { id: 'glm-5.3-flash', label: 'GLM-5.3-Flash', vendor: 'Z.AI', inputCostPer1M: 0.15, outputCostPer1M: 0.5, releasedAt: '2026-08-26' },
      { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', vendor: 'DeepSeek', inputCostPer1M: 0.15, outputCostPer1M: 0.6, releasedAt: '2026-10-17' },
    ],
    openrouter: [
      // Same model as zai/opencodego but under a provider-specific id.
      { id: 'z-ai/glm-5.3-flash', label: 'GLM-5.3-Flash', vendor: 'Z.AI', inputCostPer1M: 0.105, outputCostPer1M: 0.34, releasedAt: '2026-08-26' },
    ],
    lmstudio: [],
    ollama: [
      { id: 'llama3.2', label: 'Llama 3.2 (Ollama)', vendor: 'Ollama', inputCostPer1M: 0, outputCostPer1M: 0 },
    ],
  }
}

describe('buildModelGroups', () => {
  it('dedupes models offered by several providers and collects providers in registry order', () => {
    const groups = buildModelGroups(modelsByProvider(), order)
    const glm = groups.flatMap(g => g.models).find(m => m.model.id === 'glm-5.3-flash')
    expect(glm?.providers).toEqual(['zai', 'opencodego', 'openrouter'])
    expect(glm?.modelIdByProvider).toEqual({
      zai: 'glm-5.3-flash',
      opencodego: 'glm-5.3-flash',
      openrouter: 'z-ai/glm-5.3-flash',
    })
    // One option per unique model (vendor + label), even with differing ids.
    expect(groups.flatMap(g => g.models).filter(m => m.model.label === 'GLM-5.3-Flash')).toHaveLength(1)
  })

  it('sorts groups alphabetically by vendor', () => {
    const groups = buildModelGroups(modelsByProvider(), order)
    expect(groups.map(g => g.vendor)).toEqual(['DeepSeek', 'Ollama', 'Z.AI'])
  })

  it('sorts dated models newest-first and undated after them, labels reversed', () => {
    const groups = buildModelGroups(modelsByProvider(), order)
    const zai = groups.find(g => g.vendor === 'Z.AI')!
    expect(zai.models.map(m => m.model.id)).toEqual([
      'glm-5.4', // 2026-12-03, newest
      'glm-5.3-flash', // 2026-08-26
      'glm-5.3-flashx', // undated — reverse alphabetical block
    ])
  })

  it('merges the same DeepSeek model across providers with provider-specific ids', () => {
    const input = {
      opencodego: [
        { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash', vendor: 'DeepSeek', inputCostPer1M: 0.15, outputCostPer1M: 0.6, releasedAt: '2026-10-17' },
      ],
      openrouter: [
        { id: 'deepseek/deepseek-v4.1-flash-1017', label: 'DeepSeek V4.1 Flash', vendor: 'DeepSeek', inputCostPer1M: 0.045, outputCostPer1M: 0.25, releasedAt: '2026-10-17' },
      ],
    }
    const groups = buildModelGroups(input, ['opencodego', 'openrouter'])
    expect(groups).toHaveLength(1)
    expect(groups[0]!.vendor).toBe('DeepSeek')
    const entry = groups[0]!.models[0]!
    expect(entry.providers).toEqual(['opencodego', 'openrouter'])
    expect(entry.modelIdByProvider).toEqual({
      opencodego: 'deepseek-v4.1-flash',
      openrouter: 'deepseek/deepseek-v4.1-flash-1017',
    })
  })

  it('sorts undated models in reverse alphabetical order within a group', () => {
    const input = {
      ollama: [
        { id: 'a-model', label: 'Alpha (Ollama)', vendor: 'Ollama', inputCostPer1M: 0, outputCostPer1M: 0 },
        { id: 'z-model', label: 'Zeta (Ollama)', vendor: 'Ollama', inputCostPer1M: 0, outputCostPer1M: 0 },
        { id: 'm-model', label: 'Mid (Ollama)', vendor: 'Ollama', inputCostPer1M: 0, outputCostPer1M: 0 },
      ],
    }
    const groups = buildModelGroups(input, ['ollama'])
    expect(groups[0]!.models.map(m => m.model.id)).toEqual(['z-model', 'm-model', 'a-model'])
  })

  it('respects the given provider order (air-gapped filters cloud providers)', () => {
    const groups = buildModelGroups(modelsByProvider(), ['lmstudio', 'ollama'])
    const ids = groups.flatMap(g => g.models).map(m => m.model.id)
    expect(ids).toEqual(['llama3.2'])
    expect(ids).not.toContain('glm-5.3-flash')
  })
})
