// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ProviderId } from '~/types/llm'
import { getProvider } from '~/config/providers'
import { resolveGenerationParams } from '~/lib/generation'
import { LM_STUDIO_PLACEHOLDER_KEY, SESSION_ID_PLACEHOLDER } from './constants'
import type { ExportOptions } from './types'

/** Env variable holding the provider key; `null` for keyless/local providers. */
export function envVarName(provider: ProviderId): string | null {
  return getProvider(provider)?.envKey ?? null
}

export function sampling(opts: ExportOptions) {
  return resolveGenerationParams(opts)
}

/** Full chat-completions endpoint URL for the provider (registry-driven). */
export function chatEndpoint(provider: ProviderId, opts?: { ollamaUrl?: string, lmStudioUrl?: string }): string {
  const cfg = getProvider(provider)
  if (!cfg) return ''
  const trimmed = rawBaseUrl(provider, opts).replace(/\/+$/, '')
  return cfg.kind === 'ollama' ? `${trimmed}/api/chat` : `${trimmed}/chat/completions`
}

export interface ExtraHeader {
  name: string
  value: string
}

/** Registry-driven mandatory headers (static extras + session header) for snippets. */
export function extraHeadersFor(provider: ProviderId): ExtraHeader[] {
  const cfg = getProvider(provider)
  if (!cfg) return []
  const out: ExtraHeader[] = Object.entries(cfg.extraHeaders ?? {})
    .map(([name, value]) => ({ name, value }))
  if (cfg.sessionHeader) {
    out.push({ name: cfg.sessionHeader, value: SESSION_ID_PLACEHOLDER })
  }
  return out
}

/** JS object lines for the mandatory extra headers (trailing commas included). */
export function jsExtraHeaderLines(provider: ProviderId): string[] {
  return extraHeadersFor(provider).map(h => `    '${h.name}': '${h.value}',`)
}

/** cURL flags for the mandatory extra headers. */
export function curlExtraHeaderFlags(provider: ProviderId): string[] {
  return extraHeadersFor(provider).map(h => `-H "${h.name}: ${h.value}"`)
}

/** PHP header array lines for the mandatory extra headers. */
export function phpExtraHeaderLines(provider: ProviderId): string[] {
  return extraHeadersFor(provider).map(h => `    '${h.name}: ${h.value}',`)
}

/** API root for OpenAI-compatible SDK clients (baseURL / base_url). */
export function sdkBaseUrl(provider: ProviderId, opts?: { ollamaUrl?: string, lmStudioUrl?: string }): string {
  const cfg = getProvider(provider)
  if (!cfg) return ''
  const trimmed = rawBaseUrl(provider, opts).replace(/\/+$/, '')
  return cfg.kind === 'ollama' ? `${trimmed}/v1` : trimmed
}

function rawBaseUrl(provider: ProviderId, opts?: { ollamaUrl?: string, lmStudioUrl?: string }): string {
  const cfg = getProvider(provider)
  if (!cfg) return ''
  if (provider === 'lmstudio' && opts?.lmStudioUrl) {
    // Accept bare roots; normalize to the /v1 OpenAI-compatible base.
    const trimmed = opts.lmStudioUrl.replace(/\/+$/, '')
    return /\/v1$/.test(trimmed) ? trimmed : `${trimmed}/v1`
  }
  if (provider === 'ollama' && opts?.ollamaUrl) return opts.ollamaUrl
  return cfg.baseUrl
}

/** JS snippet fragment: Authorization header value sourced from the environment. */
export function jsAuthLine(provider: ProviderId): string | null {
  if (getProvider(provider)?.auth !== 'bearer') return null
  const env = envVarName(provider)
  if (!env) {
    return `Authorization: 'Bearer ${LM_STUDIO_PLACEHOLDER_KEY}'`
  }
  return `Authorization: 'Bearer ' + process.env.${env}`
}

/** cURL fragment: Authorization header flag. */
export function curlAuthFlag(provider: ProviderId): string | null {
  if (getProvider(provider)?.auth !== 'bearer') return null
  const env = envVarName(provider)
  if (!env) {
    return `-H "Authorization: Bearer ${LM_STUDIO_PLACEHOLDER_KEY}"`
  }
  return `-H "Authorization: Bearer $${env}"`
}

/** PHP fragment: Authorization header line. */
export function phpAuthLine(provider: ProviderId): string | null {
  if (getProvider(provider)?.auth !== 'bearer') return null
  const env = envVarName(provider)
  if (!env) {
    return `    'Authorization: Bearer ${LM_STUDIO_PLACEHOLDER_KEY}'`
  }
  return `    'Authorization: Bearer ' . getenv('${env}')`
}
