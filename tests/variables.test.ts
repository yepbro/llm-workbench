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

  it('composeUserMessage tags non-empty sections and interpolates them', () => {
    expect(composeUserMessage('Explain {{topic}}.', '', { topic: 'quantum' }))
      .toBe('<rules>\nExplain quantum.\n</rules>')
    expect(composeUserMessage('Explain {{topic}}.', 'Data: {{dataset}}', { topic: 'quantum', dataset: 'wiki' }))
      .toBe('<rules>\nExplain quantum.\n</rules>\n\n<data>\nData: wiki\n</data>')
    // Whitespace-only data is dropped.
    expect(composeUserMessage('Hi.', '   ', {})).toBe('<rules>\nHi.\n</rules>')
    // Kept content stays byte-faithful — indentation is not trimmed away.
    expect(composeUserMessage('  - item one', '', {})).toBe('<rules>\n  - item one\n</rules>')
    // Whitespace-only prompt is dropped too — a data-only message is possible.
    expect(composeUserMessage('  ', 'Row: 42', {})).toBe('<data>\nRow: 42\n</data>')
    // Multi-line sections keep their inner formatting.
    expect(composeUserMessage('Do A.\nThen B.', 'c1\nc2', {}))
      .toBe('<rules>\nDo A.\nThen B.\n</rules>\n\n<data>\nc1\nc2\n</data>')
  })
})
