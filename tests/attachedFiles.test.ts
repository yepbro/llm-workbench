// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import {
  MAX_ATTACHED_FILE_BYTES,
  MAX_TOTAL_ATTACHED_BYTES,
  defaultLabelFromName,
  readAttachedFiles,
  sanitizeFileLabel,
} from '../app/lib/attachedFiles'
import type { AttachedFile } from '../app/types/llm'

/** Minimal File-shaped stub — avoids depending on happy-dom's File. */
const makeFile = (
  name: string,
  content: string,
  opts: { size?: number, type?: string, throws?: boolean } = {},
): File =>
  ({
    name,
    size: opts.size ?? content.length,
    type: opts.type ?? 'text/plain',
    text: opts.throws
      ? async () => { throw new Error('disk error') }
      : async () => content,
  }) as unknown as File

const existing = (label: string, content = ''): AttachedFile =>
  ({ id: label, name: `${label}.md`, label, content })

describe('attachedFiles', () => {
  it('strips the extension from a file name for the default label', () => {
    expect(defaultLabelFromName('meeting-notes.md')).toBe('meeting-notes')
    expect(defaultLabelFromName('no-extension')).toBe('no-extension')
    expect(defaultLabelFromName('.hidden')).toBe('')
  })

  it('sanitizes labels to [A-Za-z0-9_.-] and falls back when empty', () => {
    expect(sanitizeFileLabel('  My Spec!  ', 'file-1')).toBe('My-Spec-')
    expect(sanitizeFileLabel('label_v2.txt', 'file-1')).toBe('label_v2.txt')
    expect(sanitizeFileLabel('   ', 'file-3')).toBe('file-3')
  })

  it('falls back to file-N when no ASCII word character survives', () => {
    // Non-Latin names would sanitize to an all-dashes tag — useless.
    expect(sanitizeFileLabel('спецификация', 'file-1')).toBe('file-1')
    expect(sanitizeFileLabel('???', 'file-4')).toBe('file-4')
  })

  it('reads files verbatim and derives labels from names', async () => {
    const { files, rejected } = await readAttachedFiles(
      [makeFile('notes.md', 'hello world')],
      [],
    )
    expect(rejected).toEqual([])
    expect(files).toHaveLength(1)
    expect(files[0]?.name).toBe('notes.md')
    expect(files[0]?.label).toBe('notes')
    expect(files[0]?.content).toBe('hello world')
  })

  it('validates by extension OR mime — a renamed .md still reads, an .exe never does', async () => {
    const renamedBinary = makeFile('payload.md', 'MZ...', { type: 'application/octet-stream' })
    const exe = makeFile('binary.exe', 'MZ...', { type: 'application/x-msdownload' })
    const allowedByMime = makeFile('doc.data', 'text', { type: 'text/plain' })

    const { files, rejected } = await readAttachedFiles([renamedBinary, exe, allowedByMime], [])
    expect(files.map(f => f.name)).toEqual(['payload.md', 'doc.data'])
    expect(rejected).toEqual([{ name: 'binary.exe', reason: 'not a supported text file (.txt/.md/.markdown)' }])
  })

  it('rejects files over the 512 KB cap with a reason', async () => {
    const big = makeFile('huge.txt', 'ignored', { size: MAX_ATTACHED_FILE_BYTES + 1 })
    const { files, rejected } = await readAttachedFiles([big], [])
    expect(files).toEqual([])
    expect(rejected).toEqual([{ name: 'huge.txt', reason: expect.stringContaining('512 KB') }])
  })

  it('rejects empty files', async () => {
    const { files, rejected } = await readAttachedFiles([makeFile('empty.txt', 'x', { size: 0 })], [])
    expect(files).toEqual([])
    expect(rejected).toEqual([{ name: 'empty.txt', reason: 'empty file' }])
  })

  it('reserves the built-in tag names for file labels', async () => {
    const { files } = await readAttachedFiles([makeFile('data.md', 'body')], [])
    expect(files.map(f => f.label)).toEqual(['data-2'])
  })

  it('rejects a file that would push the set past the total cap', async () => {    const filler = 'x'.repeat(MAX_ATTACHED_FILE_BYTES)
    const existingSet = [existing('a', filler), existing('b', filler), existing('c', filler), existing('d', filler)]
    // 4 × 512 KB = 2 MB used; anything more is over the total cap.
    const { files, rejected } = await readAttachedFiles(
      [makeFile('more.txt', 'one more byte', { size: 13 })],
      existingSet,
    )
    expect(files).toEqual([])
    expect(rejected).toEqual([{ name: 'more.txt', reason: expect.stringContaining('2 MB') }])
    expect(MAX_TOTAL_ATTACHED_BYTES).toBe(2 * 1024 * 1024)
  })

  it('counts non-ASCII content in bytes against the total cap', async () => {
    // 800k Cyrillic chars = 1.6 MB of UTF-8 bytes but only 800k code units;
    // a byte-accurate cap must reject the 600 KB ASCII addition.
    const existingSet = [existing('a', 'а'.repeat(800_000))]
    const { files, rejected } = await readAttachedFiles(
      [makeFile('b.txt', 'x'.repeat(500_000), { size: 500_000 })],
      existingSet,
    )
    expect(files).toEqual([])
    expect(rejected).toEqual([{ name: 'b.txt', reason: expect.stringContaining('2 MB') }])
  })

  it('rejects unreadable files and keeps valid siblings', async () => {
    const broken = makeFile('broken.md', 'whatever', { throws: true })
    const good = makeFile('good.md', 'fine')

    const { files, rejected } = await readAttachedFiles([broken, good], [])
    expect(files.map(f => f.name)).toEqual(['good.md'])
    expect(rejected).toEqual([{ name: 'broken.md', reason: 'could not be read' }])
  })

  it('de-duplicates labels against existing ones (-2, -3, …)', async () => {
    const first = await readAttachedFiles([makeFile('spec.md', 'one')], [])
    const second = await readAttachedFiles(
      [makeFile('spec.md', 'two'), makeFile('spec.md', 'three')],
      first.files,
    )
    expect(second.files.map(f => f.label)).toEqual(['spec-2', 'spec-3'])
    expect(second.files[0]?.content).toBe('two')
  })
})
