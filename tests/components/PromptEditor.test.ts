// Copyright (c) 2026 llm-workbench contributors. SPDX-License-Identifier: MIT

import { flushPromises, mount } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PromptEditor from '../../app/components/playground/PromptEditor.vue'
import { usePromptStore } from '../../app/stores/usePromptStore'

const uiStubs = {
  UiButton: {
    template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>',
    emits: ['click'],
  },
  UiInput: {
    template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
    props: ['modelValue'],
    emits: ['update:modelValue'],
  },
  UiLabel: { template: '<label><slot /></label>' },
  UiTextarea: {
    template: '<textarea :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
    props: ['modelValue'],
    emits: ['update:modelValue'],
  },
}

const makeFile = (
  name: string,
  content: string,
  opts: { size?: number, type?: string } = {},
): File =>
  ({
    name,
    size: opts.size ?? content.length,
    type: opts.type ?? 'text/plain',
    text: async () => content,
  }) as unknown as File

/** Replace the hidden file input's file list and fire the change event. */
async function pickFiles(wrapper: ReturnType<typeof mount>, files: File[]) {
  const input = wrapper.find('input[type="file"]')
  Object.defineProperty(input.element, 'files', { value: files, configurable: true })
  await input.trigger('change')
}

describe('PromptEditor attached files', () => {
  beforeEach(() => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
  })

  it('shows the attach control and the empty state', () => {
    const wrapper = mount(PromptEditor, { global: { stubs: uiStubs } })
    expect(wrapper.text()).toContain('Attach files')
    expect(wrapper.text()).toContain('Attached files')
    expect(wrapper.find('input[type="file"]').attributes('accept')).toBe('.txt,.md,.markdown,text/plain,text/markdown')
  })

  it('attaches picked files and renders the list', async () => {
    const wrapper = mount(PromptEditor, { global: { stubs: uiStubs } })
        await pickFiles(wrapper, [makeFile('notes.md', 'abc')])
    await flushPromises()

    const store = usePromptStore()
    expect(store.attachedFiles).toHaveLength(1)
    expect(wrapper.text()).toContain('notes.md')
    expect(wrapper.text()).toContain('3 chars')
  })

  it('shows an inline warning for rejected files (no alert)', async () => {
    const wrapper = mount(PromptEditor, { global: { stubs: uiStubs } })
    await pickFiles(wrapper, [makeFile('big.md', 'x', { size: 600 * 1024 })])
    await flushPromises()

    const store = usePromptStore()
    expect(store.attachedFiles).toHaveLength(0)
    expect(wrapper.text()).toContain('big.md')
    expect(wrapper.text()).toContain('512 KB')
  })

  it('announces warnings politely (aria-live container)', async () => {
    const wrapper = mount(PromptEditor, { global: { stubs: uiStubs } })
    await pickFiles(wrapper, [makeFile('big.md', 'x', { size: 600 * 1024 })])
    await flushPromises()
    expect(wrapper.find('ul[aria-live="polite"]').exists()).toBe(true)
  })

  it('rejects non-text files with an inline warning', async () => {
    const wrapper = mount(PromptEditor, { global: { stubs: uiStubs } })
    await pickFiles(wrapper, [makeFile('binary.exe', 'MZ...', { type: 'application/x-msdownload' })])
    await flushPromises()

    const store = usePromptStore()
    expect(store.attachedFiles).toHaveLength(0)
    expect(wrapper.text()).toContain('binary.exe')
    expect(wrapper.text()).toContain('not a supported text file')
  })

  it('edits labels through the store action', async () => {
    const wrapper = mount(PromptEditor, { global: { stubs: uiStubs } })
    await pickFiles(wrapper, [makeFile('notes.md', 'abc')])
    await flushPromises()

    const store = usePromptStore()
    const labelInput = wrapper.find('input[aria-label="Label for notes.md"]')
    await labelInput.setValue('spec!')
    expect(store.attachedFiles[0]?.label).toBe('spec-')
  })

  it('removes a file from the list', async () => {
    const wrapper = mount(PromptEditor, { global: { stubs: uiStubs } })
    await pickFiles(wrapper, [makeFile('notes.md', 'abc')])
    await flushPromises()

    const store = usePromptStore()
    await wrapper.find('button[aria-label="Remove notes.md"]').trigger('click')
    expect(store.attachedFiles).toHaveLength(0)
  })
})
