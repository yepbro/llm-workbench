// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { PROVIDERS, PROVIDER_IDS, ALL_MODELS, findModel, getProvider, modelsForProvider } from '../app/config/providers'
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

  it('looks up models by (provider, model) and by id alone', () => {
    expect(findModel('glm-5.3-flash', 'zai')?.id).toBe('glm-5.3-flash')
    expect(findModel('glm-5.3-flash', 'opencodego')?.id).toBe('glm-5.3-flash')
    expect(findModel('missing-model')).toBeUndefined()
    expect(modelsForProvider('ollama').map(m => m.id)).toEqual(['llama3.2', 'mistral'])
    expect(getProvider('nope')).toBeUndefined()
    expect(ALL_MODELS.length).toBeGreaterThan(0)
  })
})
