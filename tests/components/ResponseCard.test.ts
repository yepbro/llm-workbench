// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { describe, expect, it, vi } from 'vitest'
import ResponseCard from '../../app/components/playground/ResponseCard.vue'
import { usePromptStore } from '../../app/stores/usePromptStore'
import type { ModelResponse } from '../../app/types/llm'

const uiStubs = {
  UiCard: { template: '<div><slot /></div>' },
  UiBadge: { template: '<span v-bind="$attrs"><slot /></span>' },
  UiButton: {
    template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
    emits: ['click'],
  },
  PlaygroundJsonStructuredPreview: { template: '<div><slot /></div>' },
}

function makeResponse(overrides: Partial<ModelResponse> = {}): ModelResponse {
  return {
    slotId: 'slot-1',
    provider: 'zai',
    modelId: 'glm-5.3-flash',
    content: 'Hello',
    status: 'done',
    metrics: { latencyMs: 120, ttftMs: 40, inputTokens: 100, outputTokens: 20, costUsd: 0.001 },
    ...overrides,
  }
}

function badgeTexts(wrapper: ReturnType<typeof mount>): string[] {
  return wrapper.findAll('span').map(b => b.text().trim())
}

describe('ResponseCard chips', () => {
  it('renders the temperature chip with the value sent in the request', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: { response: makeResponse({ temperature: 0.7 }) },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper)).toContain('T 0.7')
  })

  it('hides the temperature chip when the response carries no temperature (old history)', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: { response: makeResponse() },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper).filter(t => t.startsWith('T '))).toEqual([])
  })

  it('renders the cache chip with the estimate denominator when the provider reports no prompt tokens', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: {
        response: makeResponse({ metrics: { latencyMs: 120, ttftMs: 40, inputTokens: 100, outputTokens: 20, costUsd: 0.001, cachedTokens: 87 } }),
      },
      global: { stubs: uiStubs },
    })
    const badges = badgeTexts(wrapper)
    expect(badges).toContain('Cache 87%')
    const cacheBadge = wrapper.findAll('span').find(b => b.text().includes('Cache'))
    expect(cacheBadge?.attributes('title')).toBe('87/100 prompt tokens served from cache')
  })

  it('divides by the provider-reported prompt tokens when available', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: {
        response: makeResponse({
          metrics: { latencyMs: 120, ttftMs: 40, inputTokens: 60, outputTokens: 20, costUsd: 0.001, cachedTokens: 240, promptTokens: 300 },
        }),
      },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper)).toContain('Cache 80%')
    const cacheBadge = wrapper.findAll('span').find(b => b.text().includes('Cache'))
    expect(cacheBadge?.attributes('title')).toBe('240/300 prompt tokens served from cache')
  })

  it('clamps the cache share at 100% when the estimate undercounts the cached tokens', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: {
        response: makeResponse({
          metrics: { latencyMs: 120, ttftMs: 40, inputTokens: 100, outputTokens: 20, costUsd: 0.001, cachedTokens: 240 },
        }),
      },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper)).toContain('Cache 100%')
    const cacheBadge = wrapper.findAll('span').find(b => b.text().includes('Cache'))
    expect(cacheBadge?.attributes('title')).toBe('240/100 prompt tokens served from cache')
  })

  it('shows Cache 0% as a valid reported value', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: {
        response: makeResponse({
          metrics: { latencyMs: 120, ttftMs: 40, inputTokens: 100, outputTokens: 20, costUsd: 0.001, cachedTokens: 0 },
        }),
      },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper)).toContain('Cache 0%')
  })

  it('rounds the cache share down to whole percents', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: {
        response: makeResponse({ metrics: { latencyMs: 1, ttftMs: 1, inputTokens: 300, outputTokens: 20, costUsd: 0, cachedTokens: 100 } }),
      },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper)).toContain('Cache 33%')
  })

  it('hides the cache chip when the provider reports no cache tokens', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: { response: makeResponse() },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper).filter(t => t.startsWith('Cache'))).toEqual([])
  })

  it('hides the cache chip when both denominators are zero', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: {
        response: makeResponse({ metrics: { latencyMs: 1, ttftMs: null, inputTokens: 0, outputTokens: 5, costUsd: 0, cachedTokens: 3 } }),
      },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper).filter(t => t.startsWith('Cache'))).toEqual([])
  })

  it('uses the provider promptTokens as the denominator even when the estimate is zero', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: {
        response: makeResponse({
          metrics: { latencyMs: 1, ttftMs: null, inputTokens: 0, outputTokens: 5, costUsd: 0, cachedTokens: 3, promptTokens: 100 },
        }),
      },
      global: { stubs: uiStubs },
    })
    expect(badgeTexts(wrapper)).toContain('Cache 3%')
  })

  it('renders a legacy response without the new fields without crashing', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: { response: makeResponse() },
      global: { stubs: uiStubs },
    })
    expect(wrapper.find('.text-red-400').exists()).toBe(false)
    const badges = badgeTexts(wrapper)
    expect(badges).toContain('In 100')
    expect(badges).toContain('Out 20')
    expect(badges.filter(t => t.startsWith('T ') || t.startsWith('Cache'))).toEqual([])
  })
})

describe('ResponseCard retry', () => {
  const retryButton = (wrapper: ReturnType<typeof mount>) =>
    wrapper.find('button[aria-label="Retry request"]')

  it('renders the retry icon only on error cards', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: { response: makeResponse({ status: 'error', error: 'HTTP 500' }) },
      global: { stubs: uiStubs },
    })
    expect(retryButton(wrapper).exists()).toBe(true)
    expect(retryButton(wrapper).attributes('title')).toBe('Retry request')
  })

  it('hides the retry icon on done and streaming cards', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    for (const status of ['done', 'streaming', 'cancelled', 'idle'] as const) {
      const wrapper = mount(ResponseCard, {
        props: { response: makeResponse({ status }) },
        global: { stubs: uiStubs },
      })
      expect(retryButton(wrapper).exists(), `status=${status}`).toBe(false)
    }
  })

  it('emits retry with the slot id on click', async () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const wrapper = mount(ResponseCard, {
      props: { response: makeResponse({ status: 'error', error: 'HTTP 500' }) },
      global: { stubs: uiStubs },
    })
    await retryButton(wrapper).trigger('click')
    expect(wrapper.emitted('retry')).toEqual([[{ slotId: 'slot-1' }]])
  })

  it('disables the retry icon while a run is in flight', () => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    const store = usePromptStore()
    store.isRunning = true
    const wrapper = mount(ResponseCard, {
      props: { response: makeResponse({ status: 'error', error: 'HTTP 500' }) },
      global: { stubs: uiStubs },
    })
    expect(retryButton(wrapper).attributes('disabled')).toBeDefined()
  })
})
