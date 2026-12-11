// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { composeUserMessage, detectVariables, interpolateVariables, syncVariableKeys } from '../app/lib/variables'

describe('variables', () => {
  it('detects unique variable names from prompts', () => {
    const vars = detectVariables(
      'You help {{audience}}.',
      'Explain {{topic}} to {{audience}}.',
    )
    expect(vars).toEqual(['audience', 'topic'])
  })

  it('interpolates variables into text', () => {
    const result = interpolateVariables(
      'Hello {{name}}, welcome to {{place}}.',
      { name: 'Ada', place: 'Nuxt' },
    )
    expect(result).toBe('Hello Ada, welcome to Nuxt.')
  })

  it('keeps placeholder for missing variables', () => {
    const result = interpolateVariables('Hi {{name}}', {})
    expect(result).toBe('Hi {{name}}')
  })

  it('syncs new variable keys with empty defaults', () => {
    const synced = syncVariableKeys(['topic', 'audience'], { topic: 'AI' })
    expect(synced).toEqual({ topic: 'AI', audience: '' })
  })

  it('detects variables from user data as well', () => {
    const vars = detectVariables(
      'You help {{audience}}.',
      'Explain {{topic}}.',
      'Reference: {{dataset}} for {{audience}}.',
    )
    expect(vars).toEqual(['audience', 'topic', 'dataset'])
  })

  it('composeUserMessage appends non-empty data and interpolates it', () => {
    expect(composeUserMessage('Explain {{topic}}.', '', { topic: 'quantum' }))
      .toBe('Explain quantum.')
    expect(composeUserMessage('Explain {{topic}}.', 'Data: {{dataset}}', { topic: 'quantum', dataset: 'wiki' }))
      .toBe('Explain quantum.\n\nData: wiki')
    // Whitespace-only data is dropped.
    expect(composeUserMessage('Hi.', '   ', {})).toBe('Hi.')
  })
})
