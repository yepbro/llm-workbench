// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useProviderStore } from '../app/stores/useProviderStore'
import { MAX_SLOTS } from '../app/stores/useModelSlotsStore'

describe('useProviderStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    sessionStorage.clear()
  })

  it('resolves cloud API keys from the build-time registry env map', () => {
    const store = useProviderStore()
    expect(store.getApiKey('zai')).toBe('test-zai-key')
    expect(store.getApiKey('opencodego')).toBe('test-go-key')
    expect(store.getApiKey('openrouter')).toBe('test-or-key')
    expect(store.isProviderConfigured('zai')).toBe(true)
    expect(store.isProviderConfigured('openrouter')).toBe(true)
  })

  it('stores Ollama and LM Studio endpoints and treats them as configuration', () => {
    const store = useProviderStore()
    store.setEndpoint('ollama', 'http://127.0.0.1:11434')
    store.setEndpoint('lmstudio', 'http://127.0.0.1:1234')
    expect(store.ollamaUrl).toBe('http://127.0.0.1:11434')
    expect(store.lmStudioUrl).toBe('http://127.0.0.1:1234')
    // Endpoints are not credentials — getApiKey only resolves registry env keys.
    expect(store.getApiKey('ollama')).toBe('')
    expect(store.getApiKey('lmstudio')).toBe('')
    expect(store.isProviderConfigured('lmstudio')).toBe(true)
  })

  it('airGapped filters availableProviders and remaps cloud slots to Ollama', () => {
    const store = useProviderStore()
    store.setAirGapped(true)

    expect(store.availableProviders).toEqual(['lmstudio', 'ollama'])
    expect(store.isProviderConfigured('zai')).toBe(false)
    expect(store.isProviderConfigured('openrouter')).toBe(false)
    expect(store.selectedModels.every(s => s.provider === 'ollama' || s.provider === 'lmstudio')).toBe(true)
    expect(store.streamProxyUrl).toBe('')

    store.setAirGapped(false)
    expect(store.airGapped).toBe(false)
    expect(store.availableProviders).toContain('zai')
  })

  it('updateSlot refuses cloud providers when air-gapped', () => {
    const store = useProviderStore()
    store.setAirGapped(true)
    const slotId = store.selectedModels[0]!.slotId
    store.updateSlot(slotId, 'zai', 'glm-5.3-flash')
    expect(store.selectedModels[0]!.provider).not.toBe('zai')
  })

  it('updateSlot writes provider and model when the slot exists', () => {
    const store = useProviderStore()
    const slotId = store.selectedModels[0]!.slotId
    store.updateSlot(slotId, 'openrouter', 'z-ai/glm-5.3-flash')
    expect(store.selectedModels[0]).toMatchObject({
      provider: 'openrouter',
      modelId: 'z-ai/glm-5.3-flash',
    })
    store.updateSlot('missing-slot', 'zai', 'glm-5.4')
    expect(store.selectedModels[0]!.provider).toBe('openrouter')
  })

  it('addSlot and removeSlot respect the slot limit', () => {
    const store = useProviderStore()
    while (store.selectedModels.length < MAX_SLOTS) store.addSlot()
    expect(store.selectedModels).toHaveLength(MAX_SLOTS)
    store.addSlot()
    expect(store.selectedModels).toHaveLength(MAX_SLOTS)

    const firstId = store.selectedModels[0]!.slotId
    store.removeSlot(firstId)
    expect(store.selectedModels).toHaveLength(MAX_SLOTS - 1)

    const secondId = store.selectedModels[0]!.slotId
    store.removeSlot(secondId)
    expect(store.selectedModels).toHaveLength(MAX_SLOTS - 2)

    const thirdId = store.selectedModels[0]!.slotId
    store.removeSlot(thirdId)
    expect(store.selectedModels).toHaveLength(MAX_SLOTS - 3)

    // Drain down and never below one slot
    while (store.selectedModels.length > 1) {
      store.removeSlot(store.selectedModels[0]!.slotId)
    }
    expect(store.selectedModels).toHaveLength(1)
  })

  it('sanitizeSlots keeps up to MAX_SLOTS valid slots (no silent truncation)', () => {
    const store = useProviderStore()
    const extra = Array.from({ length: MAX_SLOTS + 1 }, (_, i) => ({
      slotId: `slot-extra-${i}`,
      provider: 'zai',
      modelId: 'glm-5.3-flash',
    }))
    store.selectedModels = extra

    store.sanitizeSlots()

    expect(store.selectedModels).toHaveLength(MAX_SLOTS)
    expect(store.selectedModels.every(m => m.provider === 'zai')).toBe(true)
  })

  it('setSlotTemperature sets, clamps, and clears the override', () => {
    const store = useProviderStore()
    const slotId = store.selectedModels[0]!.slotId

    store.setSlotTemperature(slotId, 0.15)
    expect(store.selectedModels[0]?.temperature).toBe(0.15)

    // Clamped to the allowed range via resolveGenerationParams.
    store.setSlotTemperature(slotId, 99)
    expect(store.selectedModels[0]?.temperature).toBeLessThanOrEqual(2)

    store.setSlotTemperature(slotId, undefined)
    expect(store.selectedModels[0]?.temperature).toBeUndefined()

    store.setSlotTemperature(slotId, Number.NaN)
    expect(store.selectedModels[0]?.temperature).toBeUndefined()
  })

  it('sanitizeSlots normalizes temperature overrides', () => {
    const store = useProviderStore()
    store.selectedModels = [
      { slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash', temperature: 99 },
      { slotId: 'slot-2', provider: 'zai', modelId: 'glm-5.3-flash', temperature: -1 },
      { slotId: 'slot-3', provider: 'zai', modelId: 'glm-5.3-flash', temperature: 0.15 },
      { slotId: 'slot-4', provider: 'zai', modelId: 'glm-5.3-flash', temperature: 'hot' as unknown as number },
    ]

    store.sanitizeSlots()

    expect(store.selectedModels[0]?.temperature).toBe(2) // clamped to max
    expect(store.selectedModels[1]?.temperature).toBe(0) // clamped to min
    expect(store.selectedModels[2]?.temperature).toBe(0.15) // valid kept
    expect(store.selectedModels[3]?.temperature).toBeUndefined() // malformed dropped
  })

  it('refreshOllamaModels populates discovered models on success', async () => {
    const store = useProviderStore()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ models: [{ name: 'phi3:latest' }] }),
    }))

    await store.refreshOllamaModels()

    expect(store.discoveredOllamaModels?.map(m => m.id)).toEqual(['phi3:latest'])
    expect(store.modelsByProvider.ollama.map(m => m.id)).toEqual(['phi3:latest'])
    expect(store.ollamaDiscoverError).toBe('')
    expect(store.getModel('phi3:latest')?.id).toBe('phi3:latest')
  })

  it('refreshOllamaModels keeps the registry fallback and surfaces an error when fetch fails', async () => {
    const store = useProviderStore()
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    await store.refreshOllamaModels()

    expect(store.modelsByProvider.ollama.map(m => m.id)).toEqual(['llama3.2', 'mistral'])
    expect(store.ollamaDiscoverError).toMatch(/could not reach ollama/i)
  })

  it('sanitizeSlots resets slots pointing at removed providers or models', () => {
    const store = useProviderStore()
    store.selectedModels = [
      { slotId: 'slot-1', provider: 'gemini' as 'zai', modelId: 'gemini-1.5-flash' },
      { slotId: 'slot-2', provider: 'ollama', modelId: 'llama3.2' },
      { slotId: 'slot-3', provider: 'zai', modelId: 'retired-model' },
    ]

    store.sanitizeSlots()

    expect(store.selectedModels[0]).toMatchObject({ provider: 'zai', modelId: 'glm-5.3-flash' })
    expect(store.selectedModels[1]).toMatchObject({ provider: 'ollama', modelId: 'llama3.2' })
    expect(store.selectedModels[2]).toMatchObject({ provider: 'zai', modelId: 'glm-5.3-flash' })
  })

  it('keeps valid local discovery slots through sanitizeSlots', () => {
    const store = useProviderStore()
    store.selectedModels = [
      { slotId: 'slot-1', provider: 'lmstudio', modelId: 'anything-local' },
    ]

    store.sanitizeSlots()

    expect(store.selectedModels[0]).toMatchObject({ provider: 'lmstudio', modelId: 'anything-local' })
  })

  it('hydrates slots and endpoints from the combined provider persist key', () => {
    const store = useProviderStore()
    localStorage.setItem('provider', JSON.stringify({
      ollamaUrl: 'http://127.0.0.1:11434',
      lmStudioUrl: 'http://127.0.0.1:1234',
      streamProxyUrl: 'https://proxy.example/stream',
      airGapped: true,
      selectedModels: [
        { slotId: 'slot-kept', provider: 'ollama', modelId: 'phi3:latest' },
      ],
    }))

    store.migrateLegacyStorage()

    expect(store.ollamaUrl).toBe('http://127.0.0.1:11434')
    expect(store.lmStudioUrl).toBe('http://127.0.0.1:1234')
    expect(store.streamProxyUrl).toBe('https://proxy.example/stream')
    expect(store.airGapped).toBe(true)
    expect(store.selectedModels).toEqual([
      { slotId: 'slot-kept', provider: 'ollama', modelId: 'phi3:latest' },
    ])
    expect(localStorage.getItem('provider-persist-v2')).toBe('1')
  })

  it('does not re-copy combined persist after the split flag is set', () => {
    const store = useProviderStore()
    localStorage.setItem('provider-persist-v2', '1')
    localStorage.setItem('provider', JSON.stringify({
      ollamaUrl: 'http://should-not-apply:11434',
      selectedModels: [
        { slotId: 'ignored', provider: 'zai', modelId: 'glm-5.4' },
      ],
    }))

    store.migrateLegacyStorage()

    expect(store.ollamaUrl).toBe('http://localhost:11434')
    expect(store.selectedModels.map(s => s.slotId)).toEqual(['slot-1', 'slot-2'])
  })

  it('purges legacy vault storage keys on migrateLegacyStorage', () => {
    localStorage.setItem('provider-vault', '{"v":1}')
    sessionStorage.setItem('provider-session', '{"openaiKey":"sk"}')

    const store = useProviderStore()
    store.migrateLegacyStorage()

    expect(localStorage.getItem('provider-vault')).toBeNull()
    expect(sessionStorage.getItem('provider-session')).toBeNull()
  })
})
