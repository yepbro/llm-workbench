// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { AttachedFile } from '~/types/llm'

/** Hard size cap for one attached file; larger files are rejected. */
export const MAX_ATTACHED_FILE_BYTES = 512 * 1024

/** Total cap over all attached content at once; additions pushing past it are rejected. */
export const MAX_TOTAL_ATTACHED_BYTES = 2 * 1024 * 1024

/** UTF-8 byte length of a string (code units ≠ bytes for non-ASCII content). */
export function byteLength(content: string): number {
  return new TextEncoder().encode(content).length
}

const TEXT_EXTENSIONS = ['.txt', '.md', '.markdown']
const TEXT_MIME_TYPES = ['text/plain', 'text/markdown']

/** Characters allowed in a file label (used verbatim as an XML-ish tag). */
const LABEL_ALLOWED = /[^A-Za-z0-9_.-]/g

/** Tag names taken by the built-in sections; file labels get collision suffixes. */
export const RESERVED_LABELS = ['rules', 'data'] as const

/** Strip the extension from a file name — the default label source. */
export function defaultLabelFromName(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

/**
 * Reduce a raw label to a safe tag name: trim, replace every character
 * outside [A-Za-z0-9_.-] with '-'. A label with no alphanumeric character
 * left (e.g. non-Latin input like «спецификация» or '!!!') falls back to
 * `fallback` ('file-N' by convention) — all-dashes tags are useless.
 */
export function sanitizeFileLabel(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(LABEL_ALLOWED, '-')
  return /[A-Za-z0-9]/.test(cleaned) ? cleaned : fallback
}

/**
 * First free variant of `label` against `used`: the label itself, then
 * `label-2`, `label-3`, … Registers the result in `used`.
 */
export function uniqueLabel(label: string, used: Set<string>): string {
  let final = label
  if (used.has(final)) {
    let n = 2
    while (used.has(`${final}-${n}`)) n++
    final = `${final}-${n}`
  }
  used.add(final)
  return final
}

/**
 * The accept attribute is only a browser hint — validate the picked file
 * by extension or MIME type before reading it.
 */
export function isAllowedTextFile(name: string, type: string): boolean {
  const lowerName = name.toLowerCase()
  const lowerType = type.toLowerCase()
  return TEXT_EXTENSIONS.some(ext => lowerName.endsWith(ext))
    || TEXT_MIME_TYPES.includes(lowerType)
}

export interface RejectedFile {
  name: string
  reason: string
}

/**
 * Turn picked File objects into store entries: validate type, enforce the
 * per-file and total size caps, read the text, derive and de-duplicate
 * labels against the already attached ones. Rejects are reported (name +
 * reason) so the UI can show an inline warning; a file whose text cannot
 * be read is rejected too instead of failing the whole pick.
 */
export async function readAttachedFiles(
  files: File[],
  existing: AttachedFile[],
): Promise<{ files: AttachedFile[], rejected: RejectedFile[] }> {
  const rejected: RejectedFile[] = []
  const used = new Set([...existing.map(f => f.label), ...RESERVED_LABELS])
  let totalLength = existing.reduce((sum, f) => sum + byteLength(f.content), 0)

  const attached: AttachedFile[] = []
  for (const file of files) {
    if (!isAllowedTextFile(file.name, file.type)) {
      rejected.push({ name: file.name, reason: 'not a supported text file (.txt/.md/.markdown)' })
      continue
    }
    if (file.size > MAX_ATTACHED_FILE_BYTES) {
      rejected.push({ name: file.name, reason: `larger than ${MAX_ATTACHED_FILE_BYTES / 1024} KB` })
      continue
    }
    if (file.size === 0) {
      rejected.push({ name: file.name, reason: 'empty file' })
      continue
    }
    if (totalLength + file.size > MAX_TOTAL_ATTACHED_BYTES) {
      rejected.push({ name: file.name, reason: `would exceed the ${MAX_TOTAL_ATTACHED_BYTES / (1024 * 1024)} MB total attached size limit` })
      continue
    }

    let content: string
    try {
      content = await file.text()
    }
    catch {
      rejected.push({ name: file.name, reason: 'could not be read' })
      continue
    }

    const label = uniqueLabel(
      sanitizeFileLabel(defaultLabelFromName(file.name), `file-${attached.length + 1}`),
      used,
    )
    attached.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`, name: file.name, label, content })
    totalLength += byteLength(content)
  }

  return { files: attached, rejected }
}
