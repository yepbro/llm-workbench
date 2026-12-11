// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ModelSelector from '../../app/components/playground/ModelSelector.vue'
import { useProviderStore } from '../../app/stores/useProviderStore'
import { MAX_SLOTS } from '../../app/stores/useModelSlotsStore'

const uiStubs = {
  UiCard: { template: '<div><slot /></div>' },
  UiButton: {
    template: '<button v-bind="$attrs" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
    props: ['disabled', 'variant', 'size'],
    emits: ['click'],
  },
  UiBadge: { template: '<span><slot /></span>', props: ['variant'] },
}

describe('ModelSelector', () => {
  beforeEach(() => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
  })

  it('shows Refresh Ollama when an ollama slot is selected', () => {
    const wrapper = mount(ModelSelector, { global: { stubs: uiStubs } })
    expect(wrapper.text()).toContain('Refresh Ollama')
  })

  it('groups models by vendor and disables provider select for single-provider models', () => {
    const wrapper = mount(ModelSelector, { global: { stubs: uiStubs } })

    // Labs are optgroups, alphabetical (scoped to one slot's model select).
    const modelSelect = wrapper.findAll('[data-testid="model-select"]')[0]!
    const groups = modelSelect.findAll('optgroup').map(g => g.attributes('label'))
    expect(groups).toEqual([...new Set(groups)].sort((a, b) => a.localeCompare(b)))
    expect(groups.length).toBeGreaterThan(0)

    // Both default slots (glm-5.3-flash @ zai, llama3.2 @ ollama) are
    // single-provider models → both provider selects are disabled.
    const providerSelects = wrapper.findAll('[data-testid="provider-select"]')
    expect(providerSelects).toHaveLength(2)
    expect(providerSelects[0]!.attributes('disabled')).toBeDefined()
    expect(providerSelects[1]!.attributes('disabled')).toBeDefined()
  })

  it('keeps provider options limited to providers offering the chosen model', () => {
    const wrapper = mount(ModelSelector, { global: { stubs: uiStubs } })
    const providerSelects = wrapper.findAll('[data-testid="provider-select"]')
    const labels = providerSelects[0]!.findAll('option').map(o => o.text())
    expect(labels).toEqual(['Z.AI (GLM Coding Plan)'])
    expect(labels.some(t => t.includes('Ollama'))).toBe(false)
  })

  it('auto-resolves the provider on model change and remaps ids on provider switch', async () => {
    const wrapper = mount(ModelSelector, { global: { stubs: uiStubs } })
    const store = useProviderStore()

    const modelSelect = wrapper.findAll('[data-testid="model-select"]')[0]!
    // Muse Ember 1.1 (free) is offered by opencodego AND openrouter (same
    // vendor + label, different API ids) → the only multi-provider model.
    const museOption = modelSelect.findAll('option').find(o => o.text().includes('Muse Ember 1.1'))
    await modelSelect.setValue(museOption!.element.value)

    expect(store.selectedModels[0]).toMatchObject({ provider: 'opencodego', modelId: 'muse-ember-1.1-free' })

    // Switching provider keeps the model and resolves the provider-specific id.
    const providerSelect = wrapper.findAll('[data-testid="provider-select"]')[0]!
    expect(providerSelect.attributes('disabled')).toBeUndefined()
    await providerSelect.setValue('openrouter')
    expect(store.selectedModels[0]).toMatchObject({ provider: 'openrouter', modelId: 'meta/muse-ember-1.1:free' })

    const modelSelectAfter = wrapper.findAll('[data-testid="model-select"]')[0]!
    expect((modelSelectAfter.element as HTMLSelectElement).value).toBe(museOption!.element.value)
  })

  it('derives header and Add visibility from MAX_SLOTS at the boundary', async () => {
    const pinia = createTestingPinia({ stubActions: false, createSpy: vi.fn })
    setActivePinia(pinia)
    const store = useProviderStore()
    store.selectedModels = Array.from({ length: MAX_SLOTS }, (_, i) => ({
      slotId: `slot-${i}`,
      provider: 'zai',
      modelId: 'glm-5.3-flash',
    }))

    const wrapper = mount(ModelSelector, { global: { stubs: uiStubs } })

    expect(wrapper.text()).toContain(`Models (${MAX_SLOTS}/${MAX_SLOTS})`)
    const addBtn = wrapper.findAll('button').find(b => b.text().trim() === 'Add')
    expect(addBtn).toBeUndefined()
  })

  it('per-slot temperature input shows the default and writes the override into the store', async () => {
    const wrapper = mount(ModelSelector, { global: { stubs: uiStubs } })
    const store = useProviderStore()

    const tempInput = wrapper.findAll('[data-testid="slot-temperature"]')[0]!
    // The default is rendered as the value, not a placeholder.
    expect((tempInput.element as HTMLInputElement).value).toBe('0.7')

    await tempInput.setValue('0.15')
    expect(store.selectedModels[0]?.temperature).toBe(0.15)

    // Zero is a valid explicit override, not "empty".
    await tempInput.setValue('0')
    expect(store.selectedModels[0]?.temperature).toBe(0)

    await tempInput.setValue('')
    expect(store.selectedModels[0]?.temperature).toBeUndefined()
    // Cleared field falls back to displaying the default.
    expect((wrapper.findAll('[data-testid="slot-temperature"]')[0]!.element as HTMLInputElement).value).toBe('0.7')

    // Garbage input must not produce NaN in the store.
    await tempInput.setValue('abc')
    expect(store.selectedModels[0]?.temperature).toBeUndefined()

    // Accessible name references the model.
    const label = tempInput.attributes('aria-label') ?? ''
    expect(label).toContain('GLM-5.3-Flash')
  })

  it('renders a synthetic option for a slot resolved to no catalog entry', async () => {
    const wrapper = mount(ModelSelector, { global: { stubs: uiStubs } })
    const store = useProviderStore()
    store.selectedModels = [
      { slotId: 'slot-1', provider: 'ollama', modelId: 'qwen2.5:7b' },
    ]
    await nextTick()

    const modelSelect = wrapper.findAll('[data-testid="model-select"]')[0]!
    const customOption = modelSelect.findAll('option').find(o => o.text().includes('(custom)'))
    expect(customOption?.element.value).toBe('qwen2.5:7b')
    expect((modelSelect.element as HTMLSelectElement).value).toBe('qwen2.5:7b')
  })

  it('refreshes models and shows an error when discovery fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const wrapper = mount(ModelSelector, { global: { stubs: uiStubs } })
    const store = useProviderStore()

    const refreshBtn = wrapper.findAll('button').find(b => b.text().includes('Refresh Ollama'))
    await refreshBtn!.trigger('click')
    await flushPromises()

    expect(store.ollamaDiscoverError).toMatch(/could not reach ollama/i)
    expect(wrapper.text()).toMatch(/could not reach ollama/i)
  })
})
