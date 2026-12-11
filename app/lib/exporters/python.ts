// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ExportOptions } from './types'
import { envVarName, sampling, sdkBaseUrl } from './shared'

export function exportPython(opts: ExportOptions): string {
  const { temperature, maxTokens } = sampling(opts)

  if (opts.provider === 'ollama') {
    return `import json

import requests

response = requests.post(
    "${opts.ollamaUrl ?? 'http://localhost:11434'}/api/chat",
    json={
        "model": "${opts.model}",
        "messages": [
            {"role": "system", "content": ${JSON.stringify(opts.systemPrompt)}},
            {"role": "user", "content": ${JSON.stringify(opts.userPrompt)}},
        ],
        "options": {"temperature": ${temperature}, "num_predict": ${maxTokens}},
        "stream": True,
    },
    stream=True,
)
response.raise_for_status()

for line in response.iter_lines():
    if not line:
        continue
    chunk = json.loads(line)
    content = chunk.get("message", {}).get("content", "")
    if content:
        print(content, end="", flush=True)`
  }

  const env = envVarName(opts.provider)
  const apiKeyLine = env
    ? `api_key=os.environ["${env}"],`
    : `api_key="${'YOUR_API_KEY_HERE'}",  # Documentation placeholder; not a credential`

  return `import os

from openai import OpenAI

client = OpenAI(
    ${apiKeyLine}
    base_url="${sdkBaseUrl(opts.provider, opts)}",
)

stream = client.chat.completions.create(
    model="${opts.model}",
    messages=[
        {"role": "system", "content": ${JSON.stringify(opts.systemPrompt)}},
        {"role": "user", "content": ${JSON.stringify(opts.userPrompt)}},
    ],
    temperature=${temperature},
    max_tokens=${maxTokens},
    stream=True,
)

for chunk in stream:
    if chunk.choices[0].delta.content:
        print(chunk.choices[0].delta.content, end="", flush=True)`
}
