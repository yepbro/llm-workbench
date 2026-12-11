// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { defineStore, storeToRefs } from 'pinia'
import type { ProviderId } from '~/types/llm'
import { getProvider } from '~/config/providers'
import { isCloudProvider } from '~/lib/localDiscovery'
import { resolveApiKey } from '~/lib/providerKeys'
import {
  hasSplitProviderPersist,
  markProviderPersistSplit,
  purgeLegacyVaultStorage,
  readCombinedProviderPersist,
  removeCombinedProviderPersist,
} from '~/lib/providerPersist'
import { useLocalDiscoveryStore } from './useLocalDiscoveryStore'
import { useModelSlotsStore } from './useModelSlotsStore'

export const useProviderStore = defineStore('provider', () => {
  const slots = useModelSlotsStore()
  const local = useLocalDiscoveryStore()

  const { selectedModels } = storeToRefs(slots)

  const {
    ollamaUrl,
    lmStudioUrl,
    streamProxyUrl,
    discoveredOllamaModels,
    discoveredLmStudioModels,
    ollamaDiscoverError,
    localDiscoverError,
    ollamaDiscovering,
    localDiscovering,
    airGapped,
    modelsByProvider,
    availableProviders,
    getModel,
  } = storeToRefs(local)

  /**
   * Cloud providers are configured when their key was injected via `.env` at
   * build time; local providers when their endpoint URL is set.
   */
  function isProviderConfigured(provider: ProviderId): boolean {
    if (local.airGapped && isCloudProvider(provider)) return false
    const cfg = getProvider(provider)
    if (!cfg) return false
    if (cfg.envKey) return !!resolveApiKey(provider)
    if (provider === 'ollama') return !!local.ollamaUrl
    if (provider === 'lmstudio') return !!local.lmStudioUrl
    return true
  }

  function getApiKey(provider: ProviderId): string {
    // Local endpoints are not credentials — they travel via ollamaUrl/lmStudioUrl.
    return resolveApiKey(provider)
  }

  function setAirGapped(enabled: boolean) {
    local.setAirGapped(enabled)
    if (!enabled) return
    const first = local.modelsByProvider.ollama?.[0]
    slots.remapCloudSlots(first?.id ?? 'llama3.2')
  }

  function updateSlot(slotId: string, provider: ProviderId, modelId: string) {
    if (local.airGapped && isCloudProvider(provider)) return
    slots.updateSlot(slotId, provider, modelId)
  }

  function addSlot() {
    slots.addSlot({
      airGapped: local.airGapped,
      ollamaModelId: local.modelsByProvider.ollama?.[0]?.id ?? 'llama3.2',
    })
  }

  function hydrateFromCombinedPersist() {
    if (hasSplitProviderPersist()) return

    const combined = readCombinedProviderPersist()
    if (combined) {
      if (Array.isArray(combined.selectedModels) && combined.selectedModels.length) {
        slots.selectedModels = combined.selectedModels as typeof slots.selectedModels
      }
      if (typeof combined.ollamaUrl === 'string') local.ollamaUrl = combined.ollamaUrl
      if (typeof combined.lmStudioUrl === 'string') local.lmStudioUrl = combined.lmStudioUrl
      if (typeof combined.streamProxyUrl === 'string') local.streamProxyUrl = combined.streamProxyUrl
      if (typeof combined.airGapped === 'boolean') local.airGapped = combined.airGapped
    }

    markProviderPersistSplit()
  }

  function migrateLegacyStorage() {
    hydrateFromCombinedPersist()
    purgeLegacyVaultStorage()
    removeCombinedProviderPersist()
  }

  function sanitizeSlots() {
    slots.sanitizeSlots()
    // sanitizeSlots resets to a cloud default; keep air-gapped guarantees.
    if (local.airGapped) {
      slots.remapCloudSlots(local.modelsByProvider.ollama?.[0]?.id ?? 'llama3.2')
    }
  }

  return {
    selectedModels,
    ollamaUrl,
    lmStudioUrl,
    streamProxyUrl,
    discoveredOllamaModels,
    discoveredLmStudioModels,
    ollamaDiscoverError,
    localDiscoverError,
    ollamaDiscovering,
    localDiscovering,
    airGapped,
    modelsByProvider,
    availableProviders,
    getModel,
    isProviderConfigured,
    getApiKey,
    setEndpoint: local.setEndpoint,
    setAirGapped,
    updateSlot,
    addSlot,
    removeSlot: slots.removeSlot,
    setSlotTemperature: slots.setSlotTemperature,
    assertRequestAllowed: local.assertRequestAllowed,
    refreshOllamaModels: local.refreshOllamaModels,
    discoverLocalLlms: local.discoverLocalLlms,
    migrateLegacyStorage,
    sanitizeSlots,
  }
})
