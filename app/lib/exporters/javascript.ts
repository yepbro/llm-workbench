// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ExportOptions } from './types'
import { chatEndpoint, jsAuthLine, jsExtraHeaderLines, sampling } from './shared'

export function exportJavaScript(opts: ExportOptions): string {
  const { temperature, maxTokens } = sampling(opts)

  if (opts.provider === 'ollama') {
    return `const response = await fetch('${chatEndpoint(opts.provider, opts)}', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: '${opts.model}',
    messages: [
      { role: 'system', content: ${JSON.stringify(opts.systemPrompt)} },
      { role: 'user', content: ${JSON.stringify(opts.userPrompt)} },
    ],
    options: { temperature: ${temperature}, num_predict: ${maxTokens} },
    stream: true,
  }),
});

const reader = response.body.getReader();
const decoder = new TextDecoder();
let result = '';

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  const lines = decoder.decode(value).split('\\n').filter(Boolean);
  for (const line of lines) {
    const chunk = JSON.parse(line);
    result += chunk.message?.content ?? '';
    process.stdout.write(chunk.message?.content ?? '');
  }
}`
  }

  const baseUrl = chatEndpoint(opts.provider, opts)
  const authLine = jsAuthLine(opts.provider)
  const headerLines = ['    \'Content-Type\': \'application/json\',']
  if (authLine) headerLines.push(`    ${authLine},`)
  headerLines.push(...jsExtraHeaderLines(opts.provider))
  const headers = `{
${headerLines.join('\n')}
  }`

  return `const response = await fetch('${baseUrl}', {
  method: 'POST',
  headers: ${headers},
  body: JSON.stringify({
    model: '${opts.model}',
    messages: [
      { role: 'system', content: ${JSON.stringify(opts.systemPrompt)} },
      { role: 'user', content: ${JSON.stringify(opts.userPrompt)} },
    ],
    temperature: ${temperature},
    max_tokens: ${maxTokens},
    stream: true,
  }),
});

const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  const chunk = decoder.decode(value);
  // Parse SSE chunks (data: {...})
  console.log(chunk);
}`
}
