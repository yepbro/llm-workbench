// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { envVarName, useCodeExporter } from '../app/composables/useCodeExporter'
import type { ExportLanguage } from '../app/composables/useCodeExporter'

describe('useCodeExporter', () => {
  const { exportCode } = useCodeExporter()

  const secret = 'sk-super-secret-do-not-leak'
  const baseOpts = {
    provider: 'zai' as const,
    model: 'glm-5.3-flash',
    systemPrompt: 'You are helpful.',
    userPrompt: 'Say hi',
    apiKey: secret,
  }

  const languages: ExportLanguage[] = [
    'javascript',
    'python',
    'curl',
    'php',
    'sdk-typescript',
    'vercel-ai',
    'langchain-ts',
    'langchain-py',
  ]

  it.each(languages)('never interpolates the apiKey into %s snippets', (language) => {
    const code = exportCode(language, baseOpts)
    expect(code).not.toContain(secret)
    expect(code).not.toContain('YOUR_API_KEY')
  })

  it('exports JavaScript fetch snippet with env placeholder', () => {
    const code = exportCode('javascript', baseOpts)
    expect(code).toContain('fetch(')
    expect(code).toContain('glm-5.3-flash')
    expect(code).toContain('process.env.ZAI_API_KEY')
    expect(code).toContain('temperature: 0.7')
    expect(code).toContain('max_tokens: 4096')
    expect(code).not.toContain('Bearer sk-')
  })

  it('exports Python OpenAI-compatible snippet', () => {
    const code = exportCode('python', { ...baseOpts, temperature: 0.3, maxTokens: 256 })
    expect(code).toContain('from openai import OpenAI')
    expect(code).toContain('glm-5.3-flash')
    expect(code).toContain('os.environ["ZAI_API_KEY"]')
    expect(code).toContain('base_url="https://api.z.ai/api/coding/paas/v4"')
    expect(code).toContain('temperature=0.3')
    expect(code).toContain('max_tokens=256')
  })

  it('exports cURL command', () => {
    const code = exportCode('curl', baseOpts)
    expect(code).toContain('curl https://api.z.ai/api/coding/paas/v4/chat/completions')
    expect(code).toContain('Authorization')
    expect(code).toContain('$ZAI_API_KEY')
  })

  it('exports PHP curl snippet', () => {
    const code = exportCode('php', baseOpts)
    expect(code).toContain('curl_init(')
    expect(code).toContain("getenv('ZAI_API_KEY')")
    expect(code).not.toContain(secret)
  })

  it('exports Python Ollama snippet with requests and no API key', () => {
    const code = exportCode('python', {
      ...baseOpts,
      provider: 'ollama',
      model: 'llama3.2',
      ollamaUrl: 'http://localhost:11434',
    })
    expect(code).toContain('requests.post')
    expect(code).toContain('/api/chat')
    expect(code).toContain('num_predict')
    expect(code).not.toContain('OPENAI_API_KEY')
  })

  it('exports Ollama JavaScript without API key', () => {
    const code = exportCode('javascript', {
      ...baseOpts,
      provider: 'ollama',
      model: 'llama3.2',
      ollamaUrl: 'http://localhost:11434',
    })
    expect(code).toContain('http://localhost:11434/api/chat')
    expect(code).not.toContain('Authorization')
  })

  it('maps providers to environment variable names', () => {
    expect(envVarName('zai')).toBe('ZAI_API_KEY')
    expect(envVarName('opencodego')).toBe('OPENCODE_API_KEY')
    expect(envVarName('openrouter')).toBe('OPENROUTER_API_KEY')
    expect(envVarName('ollama')).toBeNull()
    expect(envVarName('lmstudio')).toBeNull()
  })

  it('exports TypeScript SDK snippet with the registry base URL', () => {
    const code = exportCode('sdk-typescript', baseOpts)
    expect(code).toContain('import OpenAI from \'openai\'')
    expect(code).toContain('baseURL: \'https://api.z.ai/api/coding/paas/v4\'')
  })

  it('exports Vercel AI SDK snippet', () => {
    const code = exportCode('vercel-ai', baseOpts)
    expect(code).toContain('createOpenAI')
    expect(code).toContain('streamText')
  })

  it('exports LangChain TypeScript and Python snippets', () => {
    const ts = exportCode('langchain-ts', baseOpts)
    expect(ts).toContain('@langchain/openai')
    expect(ts).toContain('baseURL')

    const py = exportCode('langchain-py', baseOpts)
    expect(py).toContain('langchain_openai')
    expect(py).toContain('base_url=')
  })
})
