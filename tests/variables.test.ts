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

  describe('attached files', () => {
    const file = (label: string, content: string) => ({ id: label, name: `${label}.md`, label, content })

    it('renders files as top-level sections after <data>', () => {
      expect(composeUserMessage('Explain {{topic}}.', 'Notes follow.', { topic: 'quantum' }, [
        file('spec', 'line one\nline two'),
        file('faq', 'Q: why?'),
      ])).toBe('<rules>\nExplain quantum.\n</rules>\n\n<data>\nNotes follow.\n</data>\n\n<spec>\nline one\nline two\n</spec>\n\n<faq>\nQ: why?\n</faq>')
    })

    it('renders file sections without <data> when User Data is empty', () => {
      expect(composeUserMessage('Hi.', '', {}, [file('doc', 'content')]))
        .toBe('<rules>\nHi.\n</rules>\n\n<doc>\ncontent\n</doc>')
      expect(composeUserMessage('Hi.', '', {}, [file('doc', 'content')]).includes('<data>')).toBe(false)
    })

    it('drops whitespace-only User Data while file sections still render', () => {
      const out = composeUserMessage('Hi.', '   ', {}, [file('doc', 'content')])
      expect(out.includes('<data>')).toBe(false)
      expect(out).toContain('<doc>\ncontent\n</doc>')
    })

    it('embeds file content verbatim — interpolation brackets are not replaced', () => {
      const out = composeUserMessage('Hi.', '', { topic: 'quantum' }, [
        file('raw', 'value: {{topic}} and {{missing}}'),
      ])
      expect(out).toContain('value: {{topic}} and {{missing}}')
      expect(out).not.toContain('quantum')
    })

    it('is byte-identical when called without the 4th argument (legacy calls)', () => {
      const userData = 'Row: 42'
      const legacy = composeUserMessage('Explain.', userData, { topic: 'quantum' })
      const explicit = composeUserMessage('Explain.', userData, { topic: 'quantum' }, [])
      expect(explicit).toBe(legacy)
    })

    it('keeps the output unchanged when there are no files and no data', () => {
      const noFiles = composeUserMessage('Hi.', '   ', {})
      expect(noFiles).toBe('<rules>\nHi.\n</rules>')
      expect(noFiles).not.toContain('<data>')
    })

    it('keeps file content byte-faithful (no trimming)', () => {
      const content = '  indented line  \n\n\ttabbed'
      const out = composeUserMessage('Hi.', '', {}, [file('doc', content)])
      expect(out).toBe(`<rules>\nHi.\n</rules>\n\n<doc>\n${content}\n</doc>`)
    })
  })
})
