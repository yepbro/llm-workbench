// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest'
import { buildProviderRequest, extractTextChunk } from '../app/lib/streamProviders'

describe('streamProviders', () => {
  it('builds a registry openai-compatible request with sampling defaults', () => {
    const req = buildProviderRequest({
      provider: 'zai',
      model: 'glm-5.3-flash',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
      apiKey: 'zai-key',
      temperature: 0.2,
      maxTokens: 256,
    })

    expect(req.url).toBe('https://api.z.ai/api/coding/paas/v4/chat/completions')
    expect(req.headers.Authorization).toBe('Bearer zai-key')
    expect(req.format).toBe('sse')
    expect(JSON.parse(req.body)).toMatchObject({
      model: 'glm-5.3-flash',
      temperature: 0.2,
      max_tokens: 256,
      stream: true,
      stream_options: { include_usage: true },
    })
  })

  it('applies registry extraHeaders and session header (OpenCode Go)', () => {
    const req = buildProviderRequest({
      provider: 'opencodego',
      model: 'glm-5.3-flash',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
      apiKey: 'go-key',
      sessionId: 'run-123',
    })

    expect(req.url).toBe('https://opencode.ai/inference/go/openai/v1/chat/completions')
    expect(req.headers['User-Agent']).toBe('llm-workbench/1.0')
    expect(req.headers['x-opencode-session']).toBe('run-123')
  })

  it('omits the session header when no session id is given', () => {
    const req = buildProviderRequest({
      provider: 'opencodego',
      model: 'glm-5.3-flash',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
      apiKey: 'go-key',
    })
    expect(req.headers['x-opencode-session']).toBeUndefined()
  })

  it('falls back to the LM Studio placeholder key for keyless local providers', () => {
    const req = buildProviderRequest({
      provider: 'lmstudio',
      model: 'local-model',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
      lmStudioUrl: 'http://127.0.0.1:1234',
    })

    expect(req.url).toBe('http://127.0.0.1:1234/v1/chat/completions')
    expect(req.headers.Authorization).toBe('Bearer YOUR_API_KEY_HERE')
  })

  it('builds Ollama NDJSON request with options', () => {
    const req = buildProviderRequest({
      provider: 'ollama',
      model: 'llama3.2',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
      ollamaUrl: 'http://localhost:11434',
      temperature: 0.9,
      maxTokens: 128,
    })

    expect(req.url).toBe('http://localhost:11434/api/chat')
    expect(req.format).toBe('ollama')
    expect(JSON.parse(req.body).options).toEqual({
      temperature: 0.9,
      num_predict: 128,
    })
    // Ollama's native protocol has no stream_options / cache semantics.
    expect(JSON.parse(req.body).stream_options).toBeUndefined()
  })

  it('attaches openai-style MCP tools to compatible providers', () => {
    const tools = [{ name: 'lookup', description: 'Look up', inputSchema: { type: 'object' } }]
    const body = JSON.parse(buildProviderRequest({
      provider: 'openrouter',
      model: 'z-ai/glm-5.3-flash',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
      apiKey: 'sk',
      mcpTools: tools,
    }).body)
    expect(body.tools[0].function.name).toBe('lookup')
  })

  it('throws for unknown providers', () => {
    expect(() => buildProviderRequest({
      provider: 'nope' as 'zai',
      model: 'm',
      systemPrompt: 'Sys',
      userPrompt: 'Hi',
    })).toThrow(/Unknown provider/)
  })

  it('extracts openai-compatible delta content', () => {
    expect(extractTextChunk({ choices: [{ delta: { content: 'Hi' } }] }, 'zai')).toBe('Hi')
    expect(extractTextChunk({}, 'zai')).toBe('')
  })

  it('serializes openai-style tool calls from stream deltas', () => {
    const chunk = extractTextChunk(
      { choices: [{ delta: { tool_calls: [{ function: { name: 'lookup', arguments: '{"q":1}' } }] } }] },
      'zai',
    )
    expect(JSON.parse(chunk)).toEqual({
      tool_calls: [{ function: { name: 'lookup', arguments: '{"q":1}' } }],
    })
  })

  it('extracts ollama message content', () => {
    expect(extractTextChunk({ message: { content: 'Hey' } }, 'ollama')).toBe('Hey')
    expect(extractTextChunk({ response: 'Legacy' }, 'ollama')).toBe('Legacy')
    expect(extractTextChunk({}, 'ollama')).toBe('')
  })
})
