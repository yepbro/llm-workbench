// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { localStore } from '~/lib/browserStorage'

/** Pre-split Pinia persist key used by the combined `provider` store. */
export const COMBINED_PROVIDER_PERSIST_KEY = 'provider'

/** Set after a one-time copy from `provider` into slots/local keys. */
export const PROVIDER_PERSIST_SPLIT_FLAG = 'provider-persist-v2'

export const PROVIDER_PERSIST_KEYS = {
  slots: 'provider-slots',
  local: 'provider-local',
} as const

/**
 * Storage keys written by the removed vault feature (provider-vault payload,
 * decrypted session keys, master-password verifier/salt, raw AES keys).
 * Wiped on boot.
 */
export const LEGACY_VAULT_PERSIST_KEYS = {
  local: ['provider-vault', 'llm-playground-vault-key', 'security'],
  session: ['provider-session', 'llm-playground-session-key'],
} as const

/** Secret fields that may still sit inside the legacy combined blob. */
const COMBINED_SECRET_FIELDS = [
  'openaiKey',
  'anthropicKey',
  'geminiKey',
  'groqKey',
  'encryptedPayload',
] as const

export function readCombinedProviderPersist(): Record<string, unknown> | null {
  try {
    const raw = localStore.getItem(COMBINED_PROVIDER_PERSIST_KEY)
    if (!raw) return null

    const parsed = JSON.parse(raw) as Record<string, unknown>
    const state = (parsed.state ?? parsed) as Record<string, unknown>
    if (!state || typeof state !== 'object' || Array.isArray(state)) return null

    // Never surface legacy secret fields to hydration code.
    const cleaned: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(state)) {
      if (!(COMBINED_SECRET_FIELDS as readonly string[]).includes(key)) {
        cleaned[key] = value
      }
    }
    return cleaned
  }
  catch {
    return null
  }
}

export function hasSplitProviderPersist(): boolean {
  return localStore.getItem(PROVIDER_PERSIST_SPLIT_FLAG) === '1'
}

export function markProviderPersistSplit(): void {
  localStore.setItem(PROVIDER_PERSIST_SPLIT_FLAG, '1')
}

/** Remove leftover encrypted-vault storage written by the removed vault feature. */
export function purgeLegacyVaultStorage(): void {
  for (const key of LEGACY_VAULT_PERSIST_KEYS.local) {
    localStore.removeItem(key)
  }
  for (const key of LEGACY_VAULT_PERSIST_KEYS.session) {
    sessionStorage.removeItem(key)
  }
}

/**
 * Drop the legacy combined blob. Call only AFTER hydration has copied the
 * useful fields (slots, endpoints) — the blob may still contain plaintext
 * keys from pre-encryption versions.
 */
export function removeCombinedProviderPersist(): void {
  localStore.removeItem(COMBINED_PROVIDER_PERSIST_KEY)
}
