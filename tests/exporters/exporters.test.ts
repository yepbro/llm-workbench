// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { envVarName, exportCode } from '~/lib/exporters'
import type { ExportLanguage } from '~/lib/exporters'
import {
  chatEndpoint,
  curlAuthFlag,
  jsAuthLine,
  phpAuthLine,
  sdkBaseUrl,
} from '~/lib/exporters/shared'
import type { ProviderId } from '~/types/llm'
import { LM_STUDIO_PLACEHOLDER_KEY } from '~/lib/exporters/constants'
import { PROVIDER_IDS } from '~/config/providers'

describe('lib/exporters', () => {
  const baseOpts = {
    provider: 'zai' as const,
    model: 'glm-5.3-flash',
    systemPrompt: 'You are helpful.',
    userPrompt: 'Say hi',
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
  const providers: ProviderId[] = [...PROVIDER_IDS]

  it.each(languages)('exports a non-empty %s snippet for Z.AI', (language) => {
    const code = exportCode(language, baseOpts)
    expect(code.length).toBeGreaterThan(20)
    expect(code).toContain('glm-5.3-flash')
  })

  it.each(providers)('sdk-typescript covers provider %s without secrets', (provider) => {
    const code = exportCode('sdk-typescript', {
      ...baseOpts,
      provider,
      model: provider === 'ollama' ? 'llama3.2' : provider === 'lmstudio' ? 'local-model' : baseOpts.model,
      ollamaUrl: 'http://localhost:11434',
      lmStudioUrl: 'http://localhost:1234',
      apiKey: 'sk-should-never-appear',
    })
    expect(code).not.toContain('sk-should-never-appear')
    expect(code).toContain('import OpenAI from \'openai\'')

    if (provider === 'zai') {
      expect(code).toContain('process.env.ZAI_API_KEY')
      expect(code).toContain('https://api.z.ai/api/coding/paas/v4')
    }
    else if (provider === 'opencodego') {
      expect(code).toContain('https://opencode.ai/inference/go/openai/v1')
    }
    else if (provider === 'openrouter') {
      expect(code).toContain('https://openrouter.ai/api/v1')
    }
    else if (provider === 'cloudru') {
      expect(code).toContain('https://foundation-models.api.cloud.ru/v1')
    }
    else if (provider === 'ollama') {
      expect(code).toContain('http://localhost:11434/v1')
    }
    else if (provider === 'lmstudio') {
      expect(code).toContain(LM_STUDIO_PLACEHOLDER_KEY)
    }
  })

  it.each(providers)('curl covers provider %s', (provider) => {
    const code = exportCode('curl', {
      ...baseOpts,
      provider,
      ollamaUrl: 'http://localhost:11434',
      lmStudioUrl: 'http://localhost:1234',
      apiKey: 'sk-should-never-appear',
    })
    expect(code).toMatch(/^curl /)

    if (provider === 'ollama') {
      expect(code).toContain('/api/chat')
      expect(code).toContain('num_predict')
    }
    else if (provider === 'lmstudio') {
      expect(code).toContain(LM_STUDIO_PLACEHOLDER_KEY)
    }
    else {
      const envNames: Record<string, string> = {
        zai: '$ZAI_API_KEY',
        opencodego: '$OPENCODE_API_KEY',
        openrouter: '$OPENROUTER_API_KEY',
        cloudru: '$CLOUDRU_API_KEY',
      }
      expect(code).toContain(envNames[provider]!)
    }
    if (provider === 'opencodego') {
      // OpenCode Go requires the stable session header on every request.
      expect(code).toContain('x-opencode-session: run-REPLACE_WITH_STABLE_SESSION_ID')
    }
  })

  it.each(providers)('javascript covers provider %s', (provider) => {
    const code = exportCode('javascript', {
      ...baseOpts,
      provider,
      ollamaUrl: 'http://localhost:11434',
      lmStudioUrl: 'http://localhost:1234',
      apiKey: 'sk-should-never-appear',
    })
    expect(code).toContain('await fetch(')
    expect(code).not.toContain('sk-should-never-appear')
  })

  it('never interpolates the apiKey into any snippet language', () => {
    const secret = 'sk-super-secret-value'
    for (const language of languages) {
      for (const provider of providers) {
        const code = exportCode(language, { ...baseOpts, provider, apiKey: secret })
        expect(code, `${language}/${provider}`).not.toContain(secret)
      }
    }
  })

  it('javascript uses process.env placeholder', () => {
    const code = exportCode('javascript', baseOpts)
    expect(code).toContain('process.env.ZAI_API_KEY')
  })

  it('python uses os.environ placeholder', () => {
    const code = exportCode('python', baseOpts)
    expect(code).toContain('os.environ["ZAI_API_KEY"]')
  })

  it('curl uses $ZAI_API_KEY', () => {
    const code = exportCode('curl', baseOpts)
    expect(code).toContain('$ZAI_API_KEY')
  })

  it('php uses getenv', () => {
    const code = exportCode('php', baseOpts)
    expect(code).toContain("getenv('ZAI_API_KEY')")
  })

  it('maps envVarName via the registry', () => {
    expect(envVarName('zai')).toBe('ZAI_API_KEY')
    expect(envVarName('opencodego')).toBe('OPENCODE_API_KEY')
    expect(envVarName('openrouter')).toBe('OPENROUTER_API_KEY')
    expect(envVarName('ollama')).toBeNull()
    expect(envVarName('lmstudio')).toBeNull()
  })
})

describe('lib/exporters/shared', () => {
  it('chatEndpoint returns registry endpoints', () => {
    expect(chatEndpoint('zai')).toBe('https://api.z.ai/api/coding/paas/v4/chat/completions')
    expect(chatEndpoint('opencodego')).toBe('https://opencode.ai/inference/go/openai/v1/chat/completions')
    expect(chatEndpoint('openrouter')).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(chatEndpoint('ollama', { ollamaUrl: 'http://localhost:11434' })).toBe('http://localhost:11434/api/chat')
    expect(chatEndpoint('lmstudio', { lmStudioUrl: 'http://localhost:1234' })).toBe('http://localhost:1234/v1/chat/completions')
  })

  it('sdkBaseUrl returns OpenAI-compatible API roots', () => {
    expect(sdkBaseUrl('openrouter')).toBe('https://openrouter.ai/api/v1')
    expect(sdkBaseUrl('ollama', { ollamaUrl: 'http://localhost:11434' })).toBe('http://localhost:11434/v1')
    expect(sdkBaseUrl('lmstudio', { lmStudioUrl: 'http://localhost:1234' })).toBe('http://localhost:1234/v1')
  })

  it('auth fragments cover bearer, keyless local, and ollama', () => {
    expect(jsAuthLine('zai')).toContain('process.env.ZAI_API_KEY')
    expect(jsAuthLine('lmstudio')).toContain(LM_STUDIO_PLACEHOLDER_KEY)
    expect(jsAuthLine('ollama')).toBeNull()
    expect(curlAuthFlag('opencodego')).toContain('$OPENCODE_API_KEY')
    expect(curlAuthFlag('ollama')).toBeNull()
    expect(phpAuthLine('zai')).toContain("getenv('ZAI_API_KEY')")
    expect(phpAuthLine('ollama')).toBeNull()
  })
})
