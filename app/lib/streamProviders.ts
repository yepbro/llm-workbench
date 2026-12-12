// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { StreamRequest } from '~/types/llm'
import { getProvider } from '~/config/providers'
import { resolveGenerationParams } from '~/lib/generation'
import { applyProviderTools } from '~/lib/mcp/providerTools'
import type { McpToolDefinition } from '~/lib/mcp/types'
import { LM_STUDIO_PLACEHOLDER_KEY } from '~/lib/exporters/constants'

export type StreamFormat = 'sse' | 'ollama'

export interface ProviderRequest {
  url: string
  headers: Record<string, string>
  body: string
  format: StreamFormat
}

function withTools(
  body: Record<string, unknown>,
  tools: StreamRequest['mcpTools'],
): Record<string, unknown> {
  return applyProviderTools(body, tools as McpToolDefinition[] | undefined)
}

function normalizeLmStudioBase(url: string): string {
  const trimmed = url.replace(/\/+$/, '')
  return /\/v1$/.test(trimmed) ? trimmed : `${trimmed}/v1`
}

function authHeaders(providerId: string, apiKey?: string): Record<string, string> {
  const cfg = getProvider(providerId)
  if (!cfg || cfg.auth !== 'bearer') return {}
  const key = apiKey || (cfg.localDiscovery ? LM_STUDIO_PLACEHOLDER_KEY : '')
  return { Authorization: `Bearer ${key}` }
}

/**
 * Build the HTTP request for a provider from the local registry
 * (app/config/providers.ts). All `openai-compatible` providers share one
 * request shape; only the Ollama kind has its own protocol.
 */
export function buildProviderRequest(request: StreamRequest): ProviderRequest {
  const cfg = getProvider(request.provider)
  if (!cfg) throw new Error(`Unknown provider: ${String(request.provider)}`)

  const { temperature, maxTokens } = resolveGenerationParams(request)

  // Local discovery providers accept per-request endpoint overrides.
  // LM Studio roots are normalized to their /v1 OpenAI-compatible base.
  const base = (request.provider === 'ollama' && request.ollamaUrl)
    ? request.ollamaUrl
    : (request.provider === 'lmstudio' && request.lmStudioUrl)
        ? normalizeLmStudioBase(request.lmStudioUrl)
        : cfg.baseUrl

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...authHeaders(request.provider, request.apiKey),
    ...cfg.extraHeaders,
  }
  if (cfg.sessionHeader && request.sessionId) {
    headers[cfg.sessionHeader] = request.sessionId
  }

  if (cfg.kind === 'ollama') {
    return {
      url: `${base.replace(/\/+$/, '')}/api/chat`,
      headers,
      body: JSON.stringify(withTools({
        model: request.model,
        messages: [
          { role: 'system', content: request.systemPrompt },
          { role: 'user', content: request.userPrompt },
        ],
        options: {
          temperature,
          num_predict: maxTokens,
        },
        stream: true,
      }, request.mcpTools)),
      format: 'ollama',
    }
  }

  return {
    url: `${base.replace(/\/+$/, '')}/chat/completions`,
    headers,
    body: JSON.stringify(withTools({
      model: request.model,
      messages: [
        { role: 'system', content: request.systemPrompt },
        { role: 'user', content: request.userPrompt },
      ],
      temperature,
      max_tokens: maxTokens,
      stream: true,
      // Ask OpenAI-compatible providers to append a usage chunk (prompt
      // cache hits live there); providers without support ignore the option.
      stream_options: { include_usage: true },
    }, request.mcpTools)),
    format: 'sse',
  }
}

export function extractTextChunk(parsed: Record<string, unknown>, provider: string): string {
  if (getProvider(provider)?.kind === 'ollama') {
    const message = parsed.message as { content?: string } | undefined
    return message?.content ?? (parsed.response as string | undefined) ?? ''
  }

  const choices = parsed.choices as Array<{
    delta?: {
      content?: string
      tool_calls?: Array<{ function?: { name?: string, arguments?: string } }>
    }
  }> | undefined
  const delta = choices?.[0]?.delta
  if (delta?.content) return delta.content
  const call = delta?.tool_calls?.[0]?.function
  if (call?.name) {
    return JSON.stringify({
      tool_calls: [{ function: { name: call.name, arguments: call.arguments ?? '{}' } }],
    })
  }
  return ''
}

export async function parseProviderError(response: Response): Promise<string> {
  const errorText = await response.text()
  let message = response.statusText

  try {
    const parsed = JSON.parse(errorText) as {
      error?: { message?: string }
      message?: string
    }
    message = parsed.error?.message ?? parsed.message ?? errorText
  }
  catch {
    message = errorText || message
  }

  return message
}

export function corsHint(provider: string): string {
  if (provider === 'ollama') {
    return 'Check that Ollama is running and allows browser requests (OLLAMA_ORIGINS).'
  }
  if (provider === 'lmstudio') {
    return 'Check that LM Studio server is running (local server / OpenAI-compatible) and allows browser CORS.'
  }

  return 'Some providers block browser requests. Run locally with npm run dev, or set a stream proxy URL in Settings.'
}
