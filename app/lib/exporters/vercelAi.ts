// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ExportOptions } from './types'
import { envVarName, sampling, sdkBaseUrl } from './shared'

/** Vercel AI SDK (`ai` + `@ai-sdk/openai`) streaming snippet over the provider endpoint. */
export function exportVercelAi(opts: ExportOptions): string {
  const { temperature, maxTokens } = sampling(opts)
  const system = JSON.stringify(opts.systemPrompt)
  const user = JSON.stringify(opts.userPrompt)

  const env = envVarName(opts.provider)
  const apiKeyLine = env
    ? `apiKey: process.env.${env},`
    : `// Documentation placeholder; not a credential
  apiKey: 'YOUR_API_KEY_HERE',`

  return `import { streamText } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';

const provider = createOpenAI({
  baseURL: '${sdkBaseUrl(opts.provider, opts)}',
  ${apiKeyLine}
});

const result = streamText({
  model: provider('${opts.model}'),
  system: ${system},
  prompt: ${user},
  temperature: ${temperature},
  maxOutputTokens: ${maxTokens},
});

for await (const textPart of result.textStream) {
  process.stdout.write(textPart);
}`
}
