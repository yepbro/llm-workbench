// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { PromptVariables } from '~/types/llm'

export function detectVariables(systemPrompt: string, userPrompt: string, userData = ''): string[] {
  const text = `${systemPrompt}\n${userPrompt}\n${userData}`
  const matches = text.match(/\{\{(\w+)\}\}/g) ?? []
  return [...new Set(matches.map(m => m.slice(2, -2)))]
}

export function interpolateVariables(text: string, variables: PromptVariables): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => variables[name] ?? `{{${name}}}`)
}

export function syncVariableKeys(
  detected: string[],
  current: PromptVariables,
): PromptVariables {
  const next = { ...current }
  for (const name of detected) {
    if (!(name in next)) next[name] = ''
  }
  return next
}

/**
 * Compose the final user message: the interpolated User Prompt becomes the
 * `<rules>` block and the interpolated User Data (when non-empty) becomes
 * the `<data>` block — tagged sections keep instructions and data apart.
 * Whitespace-only sections are dropped.
 */
export function composeUserMessage(
  userPrompt: string,
  userData: string,
  variables: PromptVariables,
): string {
  const rules = interpolateVariables(userPrompt, variables)
  const data = interpolateVariables(userData, variables)
  const sections: string[] = []
  // Blank (whitespace-only) sections are dropped; kept content stays
  // byte-faithful — trimming here would alter meaningful indentation.
  // Note: the tags are formatting for the model, not a trust boundary —
  // interpolated values are inserted verbatim and stay untrusted.
  if (rules.trim()) sections.push(`<rules>\n${rules}\n</rules>`)
  if (data.trim()) sections.push(`<data>\n${data}\n</data>`)
  return sections.join('\n\n')
}
