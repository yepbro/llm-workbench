// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePromptStore } from '../app/stores/usePromptStore'
import type { ModelResponse } from '../app/types/llm'

const response = (patch: Partial<ModelResponse> = {}): ModelResponse => ({
  slotId: 'slot-1',
  provider: 'openai',
  modelId: 'gpt-4o-mini',
  content: '',
  status: 'idle',
  metrics: {
    latencyMs: 0,
    ttftMs: null,
    inputTokens: 10,
    outputTokens: 0,
    costUsd: 0,
  },
  ...patch,
})

describe('usePromptStore', () => {
  beforeEach(() => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
  })

  it('interpolates variables and syncs detected keys', () => {
    const store = usePromptStore()
    store.userPrompt = 'Hello {{name}}'
    store.systemPrompt = 'Speak to {{role}}'
    store.syncVariablesFromPrompts()

    expect(store.detectedVariables).toEqual(expect.arrayContaining(['name', 'role']))
    store.setVariable('name', 'Ada')
    store.setVariable('role', 'students')
    expect(store.interpolatedUserPrompt).toBe('Hello Ada')
    expect(store.interpolatedSystemPrompt).toBe('Speak to students')

    // User Data shares the variable pool and lands in the <data> block.
    store.userData = 'Reference: {{name}} docs'
    expect(store.detectedVariables).toEqual(expect.arrayContaining(['name', 'role']))
    expect(store.interpolatedUserData).toBe('Reference: Ada docs')
    expect(store.interpolatedUserMessage).toBe('<rules>\nHello Ada\n</rules>\n\n<data>\nReference: Ada docs\n</data>')

    store.userData = '   '
    expect(store.interpolatedUserMessage).toBe('<rules>\nHello Ada\n</rules>')
  })

  it('applyPromptFile restores userData', () => {
    const store = usePromptStore()
    store.applyPromptFile({
      name: 'demo',
      variables: { topic: 'quantum' },
      systemPrompt: 'Sys',
      userPrompt: 'Explain {{topic}}.',
      userData: 'Wiki excerpt about {{topic}}',
    })
    expect(store.userData).toBe('Wiki excerpt about {{topic}}')
    expect(store.interpolatedUserData).toBe('Wiki excerpt about quantum')
  })

  it('updates responses and records history', () => {
    const store = usePromptStore()
    store.setResponses([response()])
    store.updateResponse('slot-1', { status: 'streaming', content: 'Hi' })
    expect(store.responses[0]?.content).toBe('Hi')

    store.updateResponse('slot-1', { status: 'done' })
    store.addToHistory(store.responses, [
      { slotId: 'slot-1', provider: 'openai', modelId: 'gpt-4o-mini' },
    ])
    expect(store.history).toHaveLength(1)
    expect(store.history[0]?.responses[0]?.status).toBe('done')
  })

  it('saves and loads named prompts', () => {
    const store = usePromptStore()
    store.systemPrompt = 'sys'
    store.userPrompt = 'user'
    store.savePrompt('Demo', ['tag'])
    expect(store.savedPrompts).toHaveLength(1)

    store.systemPrompt = 'changed'
    store.loadPrompt(store.savedPrompts[0]!.id)
    expect(store.systemPrompt).toBe('sys')
    expect(store.userPrompt).toBe('user')
  })

  it('keeps revisions and round-trips a .prompt file without secrets', () => {
    const store = usePromptStore()
    store.systemPrompt = 'sys v1'
    store.userPrompt = 'user v1'
    store.savePrompt('Demo')
    store.systemPrompt = 'sys v2'
    store.userPrompt = 'user v2'
    store.savePrompt('Demo')
    expect(store.savedPrompts[0]?.version).toBe(2)
    expect(store.savedPrompts[0]?.revisions).toHaveLength(1)
    expect(store.promptSnapshots.some(s => s.source === 'revision')).toBe(true)

    store.generation = { temperature: 0.2 }
    store.variables = { topic: 'x' }
    const markdown = store.exportPromptMarkdown({ name: 'Demo', model: 'gpt-4o', provider: 'openai' })
    expect(markdown).toContain('temperature: 0.2')
    expect(markdown).not.toContain('apiKey')

    store.systemPrompt = 'other'
    store.importPromptMarkdown(`---
model: gpt-4o
apiKey: sk-secret
temperature: 0.5
variables:
  topic: imported
---
## System
imported sys
## User
imported user
`)
    expect(store.systemPrompt).toBe('imported sys')
    expect(store.userPrompt).toBe('imported user')
    expect(store.generation.temperature).toBe(0.5)
    expect(store.variables.topic).toBe('imported')
    expect(JSON.stringify(store.$state)).not.toContain('sk-secret')
  })

  it('exports and imports JSON backups without secret variables', () => {
    const store = usePromptStore()
    store.variables = { topic: 'x', api_key: 'sk-live' }
    store.addToHistory([response({ content: 'out', status: 'done' })], [
      { slotId: 'slot-1', provider: 'openai', modelId: 'gpt-4o-mini' },
    ])
    store.savePrompt('Pack')

    const json = store.exportBackupJson()
    expect(json).not.toContain('sk-live')

    store.clearHistory()
    store.savedPrompts = []
    const counts = store.importBackupJson(json, 'replace')
    expect(counts.history).toBe(1)
    expect(counts.savedPrompts).toBe(1)
    expect(store.history[0]?.variables).toEqual({ topic: 'x' })
    expect(store.savedPrompts[0]?.name).toBe('Pack')
  })

  it('loads from history, clears history, and deletes saved prompts', () => {
    const store = usePromptStore()
    store.systemPrompt = 'run-sys'
    store.userPrompt = 'run-user'
    store.variables = { topic: 'alpha' }
    store.addToHistory([response({ content: 'done-out', status: 'done' })], [
      { slotId: 'slot-1', provider: 'openai', modelId: 'gpt-4o-mini' },
    ])
    const historyId = store.history[0]!.id

    store.systemPrompt = 'changed'
    store.userPrompt = 'changed'
    store.variables = {}
    store.responses = []

    store.loadFromHistory(historyId)
    expect(store.systemPrompt).toBe('run-sys')
    expect(store.userPrompt).toBe('run-user')
    expect(store.variables.topic).toBe('alpha')
    expect(store.responses[0]?.content).toBe('done-out')

    store.savePrompt('Keep')
    store.savePrompt('Drop')
    expect(store.savedPrompts).toHaveLength(2)
    store.deleteSavedPrompt(store.savedPrompts.find(p => p.name === 'Drop')!.id)
    expect(store.savedPrompts.map(p => p.name)).toEqual(['Keep'])

    store.clearHistory()
    expect(store.history).toHaveLength(0)
  })

  it('bumps saved prompt version and caps history at 100', () => {
    const store = usePromptStore()
    store.savePrompt('Demo')
    expect(store.savedPrompts[0]?.version).toBe(1)
    store.systemPrompt = 'v2'
    store.savePrompt('Demo')
    expect(store.savedPrompts[0]?.version).toBe(2)
    expect(store.savedPrompts[0]?.revisions).toHaveLength(1)

    store.history = []
    for (let i = 0; i < 105; i++) {
      store.addToHistory([response({ content: `c-${i}`, status: 'done' })], [
        { slotId: 'slot-1', provider: 'openai', modelId: 'gpt-4o-mini' },
      ])
    }
    expect(store.history).toHaveLength(100)
  })

  it('manages judge config and rubrics', () => {
    const store = usePromptStore()
    expect(store.judge.enabled).toBe(false)
    store.patchJudge({ enabled: true, scale: 10, passThreshold: 7 })
    expect(store.judge.enabled).toBe(true)
    expect(store.judge.scale).toBe(10)

    const before = store.judge.rubrics.length
    store.addJudgeRubric({ name: 'Tone', description: 'Friendly' })
    expect(store.judge.rubrics).toHaveLength(before + 1)
    const id = store.judge.rubrics.at(-1)!.id
    store.updateJudgeRubric(id, { name: 'Clarity' })
    expect(store.judge.rubrics.find(r => r.id === id)?.name).toBe('Clarity')
    store.updateJudgeRubric('missing', { name: 'x' })
    store.removeJudgeRubric(id)
    expect(store.judge.rubrics.find(r => r.id === id)).toBeUndefined()
    store.addJudgeRubric()
    expect(store.judge.rubrics.at(-1)?.name).toBe('Criterion')
  })

  it('sanitizeJudge keeps a config pointing at a judge-catalog model', () => {
    const store = usePromptStore()
    store.patchJudge({ provider: 'openrouter', modelId: 'anthropic/claude-opus-5.5' })
    store.sanitizeJudge()
    expect(store.judge.provider).toBe('openrouter')
    expect(store.judge.modelId).toBe('anthropic/claude-opus-5.5')
  })

  it('sanitizeJudge re-points stale providers/models and preserves the rest', () => {
    const store = usePromptStore()
    store.patchJudge({
      enabled: true,
      scale: 10,
      passThreshold: 7,
      provider: 'nope' as 'zai',
      modelId: 'x',
    })
    store.addJudgeRubric({ name: 'My rubric', description: 'custom' })
    store.sanitizeJudge()
    // Only the stale pair is repaired — scoring settings and rubrics survive.
    expect(store.judge.provider).toBe('zai')
    expect(store.judge.modelId).toBe('glm-5.4')
    expect(store.judge.enabled).toBe(true)
    expect(store.judge.scale).toBe(10)
    expect(store.judge.passThreshold).toBe(7)
    expect(store.judge.rubrics.some(r => r.name === 'My rubric')).toBe(true)

    // glm-5.3-flash is a Compare candidate but not a judge model — the pair
    // is re-pointed while the provider and rubrics stay.
    store.patchJudge({ provider: 'zai', modelId: 'glm-5.3-flash' })
    store.sanitizeJudge()
    expect(store.judge.provider).toBe('zai')
    expect(store.judge.modelId).toBe('glm-5.4')
    expect(store.judge.rubrics.some(r => r.name === 'My rubric')).toBe(true)
  })

  it('sanitizeJudge re-points configs referencing providers without judge models', () => {
    const store = usePromptStore()
    // Old configs could select e.g. OpenCode Go — a provider with no judge catalog.
    store.patchJudge({ provider: 'opencodego', modelId: 'qwen4-max' })
    store.sanitizeJudge()
    expect(store.judge.provider).toBe('zai')
    expect(store.judge.modelId).toBe('glm-5.4')
  })

  describe('attachedFiles', () => {
    const makeFile = (name: string, content: string, size = content.length): File =>
      ({ name, size, type: 'text/plain', text: async () => content }) as unknown as File
    const attachedFile = (label: string, content = 'content') => ({
      id: label,
      name: `${label}.md`,
      label,
      content,
    })

    it('adds files with sanitized, de-duplicated labels', async () => {
      const store = usePromptStore()
      await store.addFiles([makeFile('My Spec!.md', 'one'), makeFile('My Spec!.md', 'two')])
      expect(store.attachedFiles.map(f => f.label)).toEqual(['My-Spec-', 'My-Spec--2'])
      expect(store.attachedFiles[0]?.content).toBe('one')
    })

    it('updates labels with sanitization, a file-N fallback and de-duplication', async () => {
      const store = usePromptStore()
      await store.addFiles([makeFile('notes.md', 'x'), makeFile('spec.md', 'y')])
      const firstId = store.attachedFiles[0]!.id

      store.updateFileLabel(firstId, '  spec v2! ')
      expect(store.attachedFiles[0]?.label).toBe('spec-v2-')

      // Collision with the second file's label → -2 suffix.
      store.updateFileLabel(firstId, 'spec')
      expect(store.attachedFiles[0]?.label).toBe('spec-2')

      // Reserved tag names of the built-in sections get suffixed too.
      store.updateFileLabel(firstId, 'data')
      expect(store.attachedFiles[0]?.label).toBe('data-2')

      store.updateFileLabel(firstId, '   ')
      expect(store.attachedFiles[0]?.label).toBe('file-1')

      // Unknown ids are ignored.
      store.updateFileLabel('nope', 'hacked')
      expect(store.attachedFiles).toHaveLength(2)
    })

    it('removes single files and clears the rest', async () => {
      const store = usePromptStore()
      await store.addFiles([makeFile('a.md', 'a'), makeFile('b.md', 'b')])
      const first = store.attachedFiles[0]!.id

      store.removeFile(first)
      expect(store.attachedFiles.map(f => f.name)).toEqual(['b.md'])

      store.clearFiles()
      expect(store.attachedFiles).toEqual([])
    })

    it('round-trips files through saved prompts, revisions and history', async () => {
      const store = usePromptStore()
      await store.addFiles([makeFile('doc.md', 'file body')])
      store.userData = 'inline data'

      store.savePrompt('With files')
      const saved = store.savedPrompts[0]
      expect(saved?.attachedFiles?.[0]?.label).toBe('doc')

      store.clearFiles()
      store.loadPrompt(saved!.id)
      expect(store.attachedFiles.map(f => f.label)).toEqual(['doc'])

      store.setResponses([])
      store.addToHistory([], [])
      expect(store.history[0]?.attachedFiles?.[0]?.content).toBe('file body')

      store.clearFiles()
      store.loadFromHistory(store.history[0]!.id)
      expect(store.attachedFiles.map(f => f.label)).toEqual(['doc'])
    })

    it('resets to empty for legacy saved prompts without the field', () => {
      const store = usePromptStore()
      store.attachedFiles = [attachedFile('legacy')]
      store.savedPrompts = [{
        id: 'legacy-prompt',
        name: 'Legacy',
        systemPrompt: 's',
        userPrompt: 'u',
        tags: [],
        version: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        variables: {},
        revisions: [],
      }]

      store.loadPrompt('legacy-prompt')
      expect(store.attachedFiles).toEqual([])
    })

    it('clears attachments when a .prompt file replaces the context', () => {
      const store = usePromptStore()
      store.attachedFiles = [attachedFile('stale')]

      store.applyPromptFile({
        variables: {},
        systemPrompt: 's',
        userPrompt: 'u',
      })
      expect(store.attachedFiles).toEqual([])
    })

    it('keeps files out of the variable pool', async () => {
      const store = usePromptStore()
      store.systemPrompt = 'Static system prompt.'
      store.userPrompt = 'Static user prompt.'
      await store.addFiles([makeFile('raw.md', 'value {{topic}}')])
      expect(store.detectedVariables).not.toContain('topic')
    })
  })
})
