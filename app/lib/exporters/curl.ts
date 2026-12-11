// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ExportOptions } from './types'
import { chatEndpoint, curlAuthFlag, curlExtraHeaderFlags, sampling } from './shared'

export function exportCurl(opts: ExportOptions): string {
  const { temperature, maxTokens } = sampling(opts)
  const url = chatEndpoint(opts.provider, opts)

  if (opts.provider === 'ollama') {
    return `curl ${url} \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify({
    model: opts.model,
    messages: [
      { role: 'system', content: opts.systemPrompt },
      { role: 'user', content: opts.userPrompt },
    ],
    options: { temperature, num_predict: maxTokens },
    stream: true,
  })}'`
  }

  const authFlag = curlAuthFlag(opts.provider)
  const headerFlags = [
    '-H "Content-Type: application/json"',
    ...(authFlag ? [authFlag] : []),
    ...curlExtraHeaderFlags(opts.provider),
  ]
  const headersPart = headerFlags.map(f => `  ${f} \\`).join('\n')

  return `curl ${url} \\
${headersPart}
  -d '${JSON.stringify({
    model: opts.model,
    messages: [
      { role: 'system', content: opts.systemPrompt },
      { role: 'user', content: opts.userPrompt },
    ],
    temperature,
    max_tokens: maxTokens,
    stream: true,
  })}'`
}
