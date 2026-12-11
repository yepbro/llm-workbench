// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ExportOptions } from './types'
import { envVarName, sampling, sdkBaseUrl } from './shared'

/** Official TypeScript / Node SDK snippet (OpenAI SDK over any compatible endpoint). */
export function exportSdkTypescript(opts: ExportOptions): string {
  const { temperature, maxTokens } = sampling(opts)
  const system = JSON.stringify(opts.systemPrompt)
  const user = JSON.stringify(opts.userPrompt)

  const env = envVarName(opts.provider)
  const apiKeyLine = env
    ? `apiKey: process.env.${env},`
    : `// Documentation placeholder; not a credential
  apiKey: 'YOUR_API_KEY_HERE',`

  return `import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: '${sdkBaseUrl(opts.provider, opts)}',
  ${apiKeyLine}
});

const stream = await client.chat.completions.create({
  model: '${opts.model}',
  messages: [
    { role: 'system', content: ${system} },
    { role: 'user', content: ${user} },
  ],
  temperature: ${temperature},
  max_tokens: ${maxTokens},
  stream: true,
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content ?? '');
}`
}
