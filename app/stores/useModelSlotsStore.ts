// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { defineStore } from 'pinia'
import type { SelectedModel } from '~/types/llm'
import { getProvider } from '~/config/providers'
import { resolveGenerationParams } from '~/lib/generation'
import { isCloudProvider } from '~/lib/localDiscovery'
import { PROVIDER_PERSIST_KEYS } from '~/lib/providerPersist'

const DEFAULT_SLOTS: SelectedModel[] = [
  { slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash' },
  { slotId: 'slot-2', provider: 'ollama', modelId: 'llama3.2' },
]

/** Upper bound of parallel model slots in one Compare run. */
export const MAX_SLOTS = 8

export const useModelSlotsStore = defineStore('provider-slots', {
  state: () => ({
    // Fresh copies: the constant array must never be shared between store
    // instances (in-place slot mutations would leak across them).
    selectedModels: DEFAULT_SLOTS.map(s => ({ ...s })) as SelectedModel[],
  }),

  actions: {
    updateSlot(slotId: string, provider: SelectedModel['provider'], modelId: string) {
      const slot = this.selectedModels.find(s => s.slotId === slotId)
      if (slot) {
        slot.provider = provider
        slot.modelId = modelId
      }
    },

    /** Set (or clear — undefined) a per-slot temperature override, clamped. */
    setSlotTemperature(slotId: string, temperature: number | undefined) {
      const slot = this.selectedModels.find(s => s.slotId === slotId)
      if (!slot) return
      if (temperature === undefined || !Number.isFinite(temperature)) {
        delete slot.temperature
        return
      }
      slot.temperature = resolveGenerationParams({ temperature }).temperature
    },

    addSlot(options?: { airGapped?: boolean, ollamaModelId?: string }) {
      if (this.selectedModels.length >= MAX_SLOTS) return
      // Date.now() alone collides when slots are added within the same ms.
      const id = `slot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      if (options?.airGapped) {
        this.selectedModels.push({
          slotId: id,
          provider: 'ollama',
          modelId: options.ollamaModelId ?? 'llama3.2',
        })
        return
      }
      this.selectedModels.push({ slotId: id, provider: 'zai', modelId: 'glm-5.3-flash' })
    },

    removeSlot(slotId: string) {
      if (this.selectedModels.length <= 1) return
      this.selectedModels = this.selectedModels.filter(s => s.slotId !== slotId)
    },

    remapCloudSlots(fallbackModelId: string) {
      for (const slot of this.selectedModels) {
        if (isCloudProvider(slot.provider)) {
          slot.provider = 'ollama'
          slot.modelId = fallbackModelId
        }
      }
    },

    /**
     * Drop persisted provider/model pairs that no longer exist in the registry
     * (removed providers, retired model ids, malformed entries). No renaming
     * migration: unknown slots reset to the defaults.
     */
    sanitizeSlots() {
      const wellFormed = this.selectedModels
        .filter(s => !!s && typeof s === 'object'
          && typeof s.slotId === 'string'
          && typeof s.provider === 'string'
          && typeof s.modelId === 'string')
        .slice(0, MAX_SLOTS)

      for (const slot of wellFormed) {
        // Normalize the temperature override (finite → clamped, else dropped).
        if (typeof slot.temperature === 'number' && Number.isFinite(slot.temperature)) {
          slot.temperature = resolveGenerationParams({ temperature: slot.temperature }).temperature
        }
        else {
          delete slot.temperature
        }
        const cfg = getProvider(slot.provider)
        const valid = !!cfg
          && (cfg.localDiscovery || cfg.models.some(m => m.id === slot.modelId))
        if (!valid) {
          const fallback = DEFAULT_SLOTS[0]!
          slot.provider = fallback.provider
          slot.modelId = fallback.modelId
          // Reset slots lose their override together with the model.
          delete slot.temperature
        }
      }

      if (!wellFormed.length) {
        wellFormed.push({ ...DEFAULT_SLOTS[0]! })
      }
      this.selectedModels = wellFormed
    },
  },

  persist: {
    key: PROVIDER_PERSIST_KEYS.slots,
    pick: ['selectedModels'],
  },
})
