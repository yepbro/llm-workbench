// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import {
  PROMPT_BACKUP_VERSION,
  applyPromptBackupImport,
  createPromptBackup,
  exportPromptBackupJson,
  mergePromptBackup,
  parsePromptBackup,
  serializePromptBackup,
  upsertSavedPrompt,
} from '../app/lib/promptBackup'
import type { ExecutionHistoryEntry, SavedPrompt } from '../app/types/llm'

const historyEntry = (id: string, prompt = 'Hello'): ExecutionHistoryEntry => ({
  id,
  systemPrompt: 'Sys',
  userPrompt: prompt,
  variables: { topic: 'x', api_key: 'sk-should-not-export', auth_token: 'nope' },
  models: [{ slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash' }],
  responses: [{
    slotId: 'slot-1',
    provider: 'openai',
    modelId: 'gpt-4o-mini',
    content: 'Hi',
    status: 'done',
    metrics: { latencyMs: 10, ttftMs: 2, inputTokens: 1, outputTokens: 1, costUsd: 0 },
  }],
  createdAt: '2026-09-16T10:00:00.000Z',
})

const savedPrompt = (id: string, name: string): SavedPrompt => ({
  id,
  name,
  systemPrompt: 'Sys',
  userPrompt: 'User {{topic}}',
  tags: ['demo'],
  version: 1,
  createdAt: '2026-09-16T09:00:00.000Z',
  updatedAt: '2026-09-16T09:30:00.000Z',
  variables: { topic: 'quantum', password: 'secret-value' },
  model: 'glm-5.3-flash',
  provider: 'zai',
  generation: { temperature: 0.4, maxTokens: 256 },
  revisions: [],
})

describe('promptBackup', () => {
  it('carries attached files through export and import', () => {
    const entry = historyEntry('h1')
    entry.attachedFiles = [
      { id: 'f1', name: 'spec.md', label: 'spec', content: 'file body' },
    ]
    const prompt = savedPrompt('s1', 'With files')
    prompt.attachedFiles = [
      { id: 'f2', name: 'faq.txt', label: 'faq', content: 'Q & A' },
    ]

    const parsed = parsePromptBackup(serializePromptBackup(createPromptBackup([entry], [prompt])))
    expect(parsed.history[0]?.attachedFiles).toEqual([{ id: 'f1', name: 'spec.md', label: 'spec', content: 'file body' }])
    expect(parsed.savedPrompts[0]?.attachedFiles).toEqual([{ id: 'f2', name: 'faq.txt', label: 'faq', content: 'Q & A' }])
  })

  it('scrubs malformed attached files instead of trusting them', () => {
    const raw = {
      version: PROMPT_BACKUP_VERSION,
      history: [{
        id: 'h1',
        systemPrompt: 'Sys',
        userPrompt: 'Hello',
        models: [],
        responses: [],
        attachedFiles: [
          42,
          { name: 1, label: 'ok', content: 'no id' },
          { id: 'f1', name: 'spec.md', label: 'bad label!!', content: 'kept' },
          { id: 'f2', name: 'empty.md', content: 'no label' },
        ],
        createdAt: '2026-09-16T10:00:00.000Z',
      }],
      savedPrompts: [],
    }

    const parsed = parsePromptBackup(JSON.stringify(raw))
    expect(parsed.history[0]?.attachedFiles).toEqual([
      { id: 'f1', name: 'spec.md', label: 'bad-label--', content: 'kept' },
      { id: 'f2', name: 'empty.md', label: 'file-2', content: 'no label' },
    ])
  })

  it('re-applies size caps and label de-duplication to imported files', () => {
    const raw = {
      version: PROMPT_BACKUP_VERSION,
      history: [{
        id: 'h1',
        systemPrompt: 'Sys',
        userPrompt: 'Hello',
        models: [],
        responses: [],
        attachedFiles: [
          { id: 'huge', name: 'huge.md', label: 'huge', content: 'x'.repeat(3 * 1024 * 1024) },
          { id: 's1', name: 'spec.md', label: 'spec', content: 'first' },
          { id: 's2', name: 'spec2.md', label: 'spec', content: 'second' },
        ],
        createdAt: '2026-09-16T10:00:00.000Z',
      }],
      savedPrompts: [],
    }

    const parsed = parsePromptBackup(JSON.stringify(raw))
    // The 3 MB file is dropped; duplicate labels get -2 suffixes.
    expect(parsed.history[0]?.attachedFiles?.map(f => [f.id, f.label])).toEqual([
      ['s1', 'spec'],
      ['s2', 'spec-2'],
    ])
  })

  it('drops attachedFiles for legacy backups without the field', () => {
    const legacy = {
      version: PROMPT_BACKUP_VERSION,
      history: [{
        id: 'h1',
        systemPrompt: 'Sys',
        userPrompt: 'Hello',
        models: [],
        responses: [],
        createdAt: '2026-09-16T10:00:00.000Z',
      }],
      savedPrompts: [],
    }

    const parsed = parsePromptBackup(JSON.stringify(legacy))
    expect(parsed.history[0]?.attachedFiles).toBeUndefined()
  })

  it('carries response temperature and cached tokens through export and import', () => {
    const entry = historyEntry('h1')
    entry.responses[0]!.provider = 'zai'
    entry.responses[0]!.temperature = 1.2
    entry.responses[0]!.metrics.cachedTokens = 87
    entry.responses[0]!.metrics.promptTokens = 120

    const json = serializePromptBackup(createPromptBackup([entry], []))
    expect(json).toContain('"temperature": 1.2')
    expect(json).toContain('"cachedTokens": 87')
    expect(json).toContain('"promptTokens": 120')

    const parsed = parsePromptBackup(json)
    expect(parsed.history[0]?.responses[0]?.temperature).toBe(1.2)
    expect(parsed.history[0]?.responses[0]?.metrics.cachedTokens).toBe(87)
    expect(parsed.history[0]?.responses[0]?.metrics.promptTokens).toBe(120)
  })

  it('scrubs malformed temperature/cache values to undefined', () => {
    const raw = {
      version: PROMPT_BACKUP_VERSION,
      history: [{
        id: 'h1',
        systemPrompt: 'Sys',
        userPrompt: 'Hello',
        models: [],
        responses: [{
          slotId: 'slot-1',
          provider: 'zai',
          modelId: 'glm-5.3-flash',
          content: 'Hi',
          status: 'done',
          temperature: 'hot',
          metrics: { latencyMs: 1, ttftMs: null, inputTokens: 1, outputTokens: 1, costUsd: 0, cachedTokens: -3 },
        }],
        createdAt: '2026-09-16T10:00:00.000Z',
      }],
    }

    const parsed = parsePromptBackup(JSON.stringify(raw))
    const response = parsed.history[0]?.responses[0]
    expect(response?.temperature).toBeUndefined()
    expect(response?.metrics.cachedTokens).toBeUndefined()
  })

  it('imports a legacy backup without the new fields without crashing', () => {
    const legacy = {
      version: PROMPT_BACKUP_VERSION,
      history: [{
        id: 'h1',
        systemPrompt: 'Sys',
        userPrompt: 'Hello',
        models: [{ slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash' }],
        responses: [{
          slotId: 'slot-1',
          provider: 'zai',
          modelId: 'glm-5.3-flash',
          content: 'Hi',
          status: 'done',
          metrics: { latencyMs: 10, ttftMs: 2, inputTokens: 1, outputTokens: 1, costUsd: 0 },
        }],
        createdAt: '2026-09-16T10:00:00.000Z',
      }],
      savedPrompts: [],
    }

    const parsed = parsePromptBackup(JSON.stringify(legacy))
    const response = parsed.history[0]?.responses[0]
    expect(response?.temperature).toBeUndefined()
    expect(response?.metrics.cachedTokens).toBeUndefined()
    expect(response?.metrics.inputTokens).toBe(1)
  })

  it('serializes a versioned backup and strips secret variables', () => {
    const payload = createPromptBackup(
      [historyEntry('h1')],
      [savedPrompt('s1', 'Demo')],
      '2026-09-16T12:00:00.000Z',
    )
    const json = serializePromptBackup(payload)

    expect(payload.version).toBe(PROMPT_BACKUP_VERSION)
    expect(json).toContain('"version": 1')
    expect(json).not.toContain('sk-should-not-export')
    expect(json).not.toContain('auth_token')
    expect(json).not.toContain('secret-value')
    expect(json).not.toContain('encryptedPayload')
    expect(json).not.toContain('passwordVerifier')
    expect(payload.history[0]?.variables).toEqual({ topic: 'x' })
    expect(payload.savedPrompts[0]?.variables).toEqual({ topic: 'quantum' })
  })

  it('round-trips parse after serialize', () => {
    const original = createPromptBackup([historyEntry('h1')], [savedPrompt('s1', 'Demo')])
    const parsed = parsePromptBackup(serializePromptBackup(original))
    expect(parsed.history).toHaveLength(1)
    expect(parsed.savedPrompts).toHaveLength(1)
    expect(parsed.history[0]?.id).toBe('h1')
    expect(parsed.savedPrompts[0]?.name).toBe('Demo')
    expect(parsed.savedPrompts[0]?.generation).toEqual({ temperature: 0.4, maxTokens: 256 })
  })

  it('carries userData through export and parse for history, saved prompts, and revisions', () => {
    const history = historyEntry('h1')
    history.userData = 'Reference {{topic}} data'
    history.models[0]!.temperature = 0.15
    const saved = savedPrompt('s1', 'Demo')
    saved.userData = 'Saved data block'
    saved.revisions = [{
      version: 1,
      systemPrompt: 'Old sys',
      userPrompt: 'Old user',
      variables: { topic: 'old' },
      savedAt: '2026-09-16T09:15:00.000Z',
      userData: 'Old data block',
    }]

    const parsed = parsePromptBackup(serializePromptBackup(createPromptBackup([history], [saved])))

    expect(parsed.history[0]?.userData).toBe('Reference {{topic}} data')
    expect(parsed.history[0]?.models[0]?.temperature).toBe(0.15)
    expect(parsed.savedPrompts[0]?.userData).toBe('Saved data block')
    expect(parsed.savedPrompts[0]?.revisions?.[0]?.userData).toBe('Old data block')
  })

  it('rejects invalid JSON and unsupported versions', () => {
    expect(() => parsePromptBackup('{')).toThrow(/invalid json/i)
    expect(() => parsePromptBackup(JSON.stringify({ version: 99, history: [], savedPrompts: [] }))).toThrow(/unsupported/i)
  })

  it('schema-validates backup envelopes with valibot safeParse', async () => {
    const { promptBackupSchema } = await import('../app/lib/schemas/promptBackup')
    const { safeParse } = await import('valibot')

    const ok = safeParse(promptBackupSchema, {
      version: 1,
      history: [],
      savedPrompts: [],
    })
    expect(ok.success).toBe(true)

    const bad = safeParse(promptBackupSchema, { version: 2 })
    expect(bad.success).toBe(false)
    if (!bad.success) {
      expect(JSON.stringify(bad.issues)).not.toMatch(/apiKey|sk-/i)
    }
  })

  it('merges by id without dropping local-only items', () => {
    const current = {
      history: [historyEntry('local-h')],
      savedPrompts: [savedPrompt('local-s', 'Local')],
    }
    const incoming = createPromptBackup(
      [historyEntry('import-h', 'Imported')],
      [savedPrompt('local-s', 'Updated')],
    )
    const merged = mergePromptBackup(current, incoming)
    expect(merged.history.map(h => h.id).sort()).toEqual(['import-h', 'local-h'])
    expect(merged.savedPrompts).toHaveLength(1)
    expect(merged.savedPrompts[0]?.name).toBe('Updated')
  })

  it('exports and applies replace/merge via store-facing helpers', () => {
    const json = exportPromptBackupJson([historyEntry('h1')], [savedPrompt('s1', 'Demo')])
    expect(json).toContain('"version": 1')

    const replaced = applyPromptBackupImport(
      { history: [historyEntry('old')], savedPrompts: [savedPrompt('old-s', 'Old')] },
      json,
      'replace',
    )
    expect(replaced.history.map(h => h.id)).toEqual(['h1'])
    expect(replaced.savedPrompts.map(p => p.name)).toEqual(['Demo'])
    expect(replaced.imported).toEqual({ history: 1, savedPrompts: 1 })

    const merged = applyPromptBackupImport(
      { history: [historyEntry('keep')], savedPrompts: [savedPrompt('keep-s', 'Keep')] },
      json,
      'merge',
    )
    expect(merged.history.map(h => h.id).sort()).toEqual(['h1', 'keep'])
    expect(merged.savedPrompts.map(p => p.name).sort()).toEqual(['Demo', 'Keep'])
  })

  it('upserts saved prompts with revisions on rename collision', () => {
    const draft = {
      systemPrompt: 'sys',
      userPrompt: 'user',
      variables: { topic: 'a' },
      generation: { temperature: 0.5 },
      userData: 'old data block',
    }
    const created = upsertSavedPrompt([], draft, 'Demo', ['tag'], { model: 'glm-5.3-flash', provider: 'zai' }, {
      now: '2026-09-19T00:00:00.000Z',
      createId: () => 'id-1',
    })
    expect(created.prompt.version).toBe(1)
    expect(created.prompt.userData).toBe('old data block')
    expect(created.savedPrompts).toHaveLength(1)

    const bumped = upsertSavedPrompt(
      created.savedPrompts,
      { ...draft, systemPrompt: 'sys-v2', userPrompt: 'user-v2', userData: 'new data block' },
      'Demo',
      [],
      {},
      { now: '2026-09-19T01:00:00.000Z', createId: () => 'unused' },
    )
    expect(bumped.prompt.version).toBe(2)
    expect(bumped.prompt.systemPrompt).toBe('sys-v2')
    expect(bumped.prompt.userData).toBe('new data block')
    expect(bumped.prompt.revisions).toHaveLength(1)
    expect(bumped.prompt.revisions[0]?.systemPrompt).toBe('sys')
    // The outgoing version's User Data survives in the revision snapshot.
    expect(bumped.prompt.revisions[0]?.userData).toBe('old data block')
    expect(bumped.savedPrompts).toHaveLength(1)
  })
})
