// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ExportOptions } from './types'
import { envVarName, sampling, sdkBaseUrl } from './shared'

/** LangChain.js chat-model streaming snippet. */
export function exportLangchainTs(opts: ExportOptions): string {
  const { temperature, maxTokens } = sampling(opts)
  const system = JSON.stringify(opts.systemPrompt)
  const user = JSON.stringify(opts.userPrompt)

  if (opts.provider === 'ollama') {
    const base = (opts.ollamaUrl ?? 'http://localhost:11434').replace(/\/+$/, '')
    return `import { ChatOllama } from '@langchain/ollama';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';

const model = new ChatOllama({
  model: '${opts.model}',
  baseUrl: '${base}',
  temperature: ${temperature},
  numPredict: ${maxTokens},
});

const stream = await model.stream([
  new SystemMessage(${system}),
  new HumanMessage(${user}),
]);

for await (const chunk of stream) {
  process.stdout.write(chunk.content.toString());
}`
  }

  const env = envVarName(opts.provider)
  const apiKeyLine = env
    ? `apiKey: process.env.${env},`
    : `// Documentation placeholder; not a credential
  apiKey: 'YOUR_API_KEY_HERE',`

  return `import { ChatOpenAI } from '@langchain/openai';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';

const model = new ChatOpenAI({
  model: '${opts.model}',
  ${apiKeyLine}
  configuration: { baseURL: '${sdkBaseUrl(opts.provider, opts)}' },
  temperature: ${temperature},
  maxTokens: ${maxTokens},
  streaming: true,
});

const stream = await model.stream([
  new SystemMessage(${system}),
  new HumanMessage(${user}),
]);

for await (const chunk of stream) {
  process.stdout.write(chunk.content.toString());
}`
}

/** LangChain Python chat-model streaming snippet. */
export function exportLangchainPy(opts: ExportOptions): string {
  const { temperature, maxTokens } = sampling(opts)
  const system = JSON.stringify(opts.systemPrompt)
  const user = JSON.stringify(opts.userPrompt)

  if (opts.provider === 'ollama') {
    const base = (opts.ollamaUrl ?? 'http://localhost:11434').replace(/\/+$/, '')
    return `from langchain_ollama import ChatOllama
from langchain_core.messages import HumanMessage, SystemMessage

model = ChatOllama(
    model="${opts.model}",
    base_url="${base}",
    temperature=${temperature},
    num_predict=${maxTokens},
)

for chunk in model.stream([
    SystemMessage(content=${system}),
    HumanMessage(content=${user}),
]):
    print(chunk.content, end="", flush=True)`
  }

  const env = envVarName(opts.provider)
  const apiKeyLine = env
    ? `api_key=os.environ["${env}"],`
    : `# Documentation placeholder; not a credential
    api_key="YOUR_API_KEY_HERE",`

  return `import os

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

model = ChatOpenAI(
    model="${opts.model}",
    ${apiKeyLine}
    base_url="${sdkBaseUrl(opts.provider, opts)}",
    temperature=${temperature},
    max_tokens=${maxTokens},
    streaming=True,
)

for chunk in model.stream([
    SystemMessage(content=${system}),
    HumanMessage(content=${user}),
]):
    print(chunk.content, end="", flush=True)`
}
