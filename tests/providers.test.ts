// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { PROVIDERS, PROVIDER_IDS, ALL_MODELS, findModel, getProvider, modelsForProvider } from '../app/config/providers'
import { buildModelGroups } from '../app/lib/modelGroups'
import type { ProviderId } from '../../app/types/llm'

describe('config/providers', () => {
  it('derives a literal ProviderId union from the registry', () => {
    const ids: ProviderId[] = ['zai', 'opencodego', 'openrouter', 'lmstudio', 'ollama']
    expect(ids).toEqual([...PROVIDER_IDS])
  })

  it('has unique provider ids and unique env keys', () => {
    expect(new Set(PROVIDERS.map(p => p.id)).size).toBe(PROVIDERS.length)
    const envKeys = PROVIDERS.map(p => p.envKey).filter((k): k is string => !!k)
    expect(new Set(envKeys).size).toBe(envKeys.length)
  })

  it('gives every provider a valid catalog: vendor, costs, and release-date format', () => {
    for (const p of PROVIDERS) {
      if (p.envKey) {
        expect(p.models.length, p.id).toBeGreaterThan(0)
      }
      else {
        expect(p.auth === 'none' || p.localDiscovery, p.id).toBe(true)
      }
      for (const m of p.models) {
        expect(m.vendor, `${p.id}/${m.id}`).toBeTruthy()
        expect(m.inputCostPer1M, `${p.id}/${m.id}`).toBeGreaterThanOrEqual(0)
        expect(m.outputCostPer1M, `${p.id}/${m.id}`).toBeGreaterThanOrEqual(0)
        if (m.releasedAt) {
          expect(m.releasedAt, `${p.id}/${m.id} releasedAt`).toMatch(/^\d{4}-\d{2}-\d{2}$/)
          expect(Number.isNaN(Date.parse(m.releasedAt)), `${p.id}/${m.id} releasedAt`).toBe(false)
        }
      }
    }
  })

  it('pins the curated catalog ids per provider', () => {
    expect(modelsForProvider('zai').map(m => m.id)).toEqual(['glm-5.3-flash'])
    expect(modelsForProvider('opencodego').map(m => m.id)).toEqual([
      'subq-savant-1.4-free',
      'muse-ember-1.1-free',
      'iceman-contributor-free',
      'beam-contributor',
      'hy4-flash',
      'muse-spark-1.3-contributor',
      'muse-spark-1.2-contributor',
      'deepseek-v4.1-flash',
      'mimo-v2.6-flash',
      'longcat-2.5',
      'qwen3.8-flash',
      'qwen3.7-plus',
      'gpt-6-luna',
      'minimax-m3.1-flash',
      'claude-haiku-5-5',
      'mimo-v2.6-pro',
      'minimax-m3',
      'step-5',
      'minimax-m4',
      'qwen4-max',
      'grok-4.7',
    ])
    expect(modelsForProvider('openrouter').map(m => m.id)).toEqual([
      'meta/muse-ember-1.1:free',
      'amazon/ergo-1.0',
      'google/gemini-4-hydrogen',
      'google/gemini-3.8-flash',
      'inclusionai/ling-3.2-air',
      'upstage/solar-pro-4-contributor',
      'meta/muse-ember',
      'upstage/solar-mini-4-5',
      'xiaomi/mimo-v2.6-flash-mopd',
      'thinkingmachines/inkling-2-mini',
      'inclusionai/ling-3.2-flash',
      'baidu/ernie-5.5-flash-preview',
      'thinkingmachines/inkling-2-small',
      'tencent/hy4',
    ])
  })

  it('dedupes only true same-model pairs in the real registry', () => {
    const groups = buildModelGroups(
      Object.fromEntries(PROVIDERS.map(p => [p.id, [...p.models]])),
      PROVIDER_IDS,
    )
    const multi = groups
      .flatMap(g => g.models)
      .filter(m => m.providers.length > 1)
    expect(multi.map(m => m.model.label)).toEqual(['Muse Ember 1.1 (free)'])
    expect(multi[0]!.providers).toEqual(['opencodego', 'openrouter'])
  })

  it('looks up models by (provider, model) and by id alone', () => {
    expect(findModel('glm-5.3-flash', 'zai')?.id).toBe('glm-5.3-flash')
    expect(findModel('hy4-flash', 'opencodego')?.id).toBe('hy4-flash')
    expect(findModel('glm-5.3-flash', 'opencodego')).toBeUndefined()
    expect(findModel('missing-model')).toBeUndefined()
    expect(modelsForProvider('ollama').map(m => m.id)).toEqual(['llama3.2', 'mistral'])
    expect(getProvider('nope')).toBeUndefined()
    expect(ALL_MODELS.length).toBeGreaterThan(0)
  })
})
