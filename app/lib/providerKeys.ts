// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { getProvider } from '~/config/providers'

/**
 * Provider API keys, injected at build time from `.env` via the
 * `__PROVIDER_KEYS__` define in nuxt.config.ts. The map is keyed by each
 * provider's `envKey` from app/config/providers.ts.
 *
 * Keys live only on this machine (`.env` is gitignored). Never publish a
 * production build made with real keys.
 */
declare const __PROVIDER_KEYS__: Record<string, string> | undefined

const RAW_PROVIDER_KEYS: Record<string, string> = typeof __PROVIDER_KEYS__ !== 'undefined'
  ? __PROVIDER_KEYS__
  : {}

/** Resolve the API key for a registry provider; empty string when keyless. */
export function resolveApiKey(providerId: string): string {
  const envKey = getProvider(providerId)?.envKey
  if (!envKey) return ''
  return RAW_PROVIDER_KEYS[envKey] ?? ''
}
