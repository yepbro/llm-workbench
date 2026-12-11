<!-- Copyright (c) 2026 llm-workbench contributors. SPDX-License-Identifier: MIT -->

<script setup lang="ts">
import { Plus, Radar, RefreshCw, Trash2 } from '@lucide/vue'
import { DEFAULT_TEMPERATURE, TEMPERATURE_MAX, TEMPERATURE_MIN } from '~/lib/generation'
import type { ProviderId } from '~/types/llm'
import { PROVIDERS } from '~/config/providers'
import { MAX_SLOTS } from '~/stores/useModelSlotsStore'
import { buildModelGroups, type SelectorModel } from '~/lib/modelGroups'

const providerStore = useProviderStore()
const promptStore = usePromptStore()

const defaultTemperature = computed(() =>
  promptStore.generation.temperature ?? DEFAULT_TEMPERATURE,
)

function onTemperatureChange(slotId: string, raw: string) {
  providerStore.setSlotTemperature(slotId, raw === '' ? undefined : Number(raw))
}

const providerLabels: Record<string, string> = Object.fromEntries(
  PROVIDERS.map(p => [p.id, p.label]),
)

const modelGroups = computed(() =>
  buildModelGroups(providerStore.modelsByProvider, providerStore.availableProviders),
)

const allModels = computed(() => modelGroups.value.flatMap(g => g.models))

const entryBySlotId = computed<Record<string, SelectorModel | undefined>>(() => {
  const map: Record<string, SelectorModel | undefined> = {}
  for (const slot of providerStore.selectedModels) {
    map[slot.slotId] = allModels.value.find(m =>
      m.providers.includes(slot.provider as ProviderId)
      && m.modelIdByProvider[slot.provider] === slot.modelId)
  }
  return map
})

function providersForSlot(slot: { slotId: string, provider: ProviderId, modelId: string }): ProviderId[] {
  const entry = entryBySlotId.value[slot.slotId]
  return entry?.providers.length ? [...entry.providers] : [slot.provider]
}

function isProviderLocked(slot: { slotId: string, provider: ProviderId, modelId: string }): boolean {
  return providersForSlot(slot).length <= 1
}

function onModelChange(slotId: string, key: string) {
  const entry = allModels.value.find(m => m.key === key)
  const provider = entry?.providers[0]
  const modelId = provider ? entry?.modelIdByProvider[provider] : undefined
  if (provider && modelId) providerStore.updateSlot(slotId, provider, modelId)
}

function onProviderChange(slotId: string, providerId: ProviderId) {
  const slot = providerStore.selectedModels.find(s => s.slotId === slotId)
  const entry = slot ? entryBySlotId.value[slot.slotId] : undefined
  const modelId = entry?.modelIdByProvider[providerId]
  if (slot && modelId) providerStore.updateSlot(slotId, providerId, modelId)
}

function asProviderId(value: string): ProviderId {
  return value as ProviderId
}

const hasOllamaSlot = computed(() =>
  providerStore.selectedModels.some(s => s.provider === 'ollama'),
)

async function refreshOllama() {
  await providerStore.refreshOllamaModels()
}

async function detectLocal() {
  await providerStore.discoverLocalLlms()
}
</script>

<template>
  <UiCard class="p-4">
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <h3 class="text-sm font-medium">Models ({{ providerStore.selectedModels.length }}/{{ MAX_SLOTS }})</h3>
      <div class="flex flex-wrap gap-2">
        <UiButton
          variant="outline"
          size="sm"
          :disabled="providerStore.localDiscovering"
          @click="detectLocal"
        >
          <Radar class="h-4 w-4" :class="{ 'animate-spin': providerStore.localDiscovering }" />
          {{ providerStore.localDiscovering ? 'Detecting…' : 'Detect local LLMs' }}
        </UiButton>
        <UiButton
          v-if="hasOllamaSlot"
          variant="outline"
          size="sm"
          :disabled="providerStore.ollamaDiscovering"
          @click="refreshOllama"
        >
          <RefreshCw class="h-4 w-4" :class="{ 'animate-spin': providerStore.ollamaDiscovering }" />
          {{ providerStore.ollamaDiscovering ? 'Refreshing…' : 'Refresh Ollama' }}
        </UiButton>
        <UiButton
          v-if="providerStore.selectedModels.length < MAX_SLOTS"
          variant="outline"
          size="sm"
          @click="providerStore.addSlot()"
        >
          <Plus class="h-4 w-4" />
          Add
        </UiButton>
      </div>
    </div>

    <p v-if="providerStore.localDiscoverError" class="text-xs text-destructive mb-3">
      {{ providerStore.localDiscoverError }}
    </p>
    <p v-else-if="hasOllamaSlot && providerStore.ollamaDiscoverError" class="text-xs text-destructive mb-3">
      {{ providerStore.ollamaDiscoverError }}
    </p>
    <p v-if="providerStore.airGapped" class="text-xs text-muted-foreground mb-3">
      Air-gapped mode is on — only Ollama and LM Studio are selectable.
    </p>

    <div class="space-y-2">
      <div
        v-for="slot in providerStore.selectedModels"
        :key="slot.slotId"
        class="flex flex-wrap items-center gap-2"
      >
        <!-- Model first: groups = labs, alphabetical; dated models newest-first.
             A slot resolved to no catalog entry (stale/discovered model) renders
             a synthetic custom option so the control stays truthful. -->
        <select
          :value="entryBySlotId[slot.slotId]?.key ?? slot.modelId"
          data-testid="model-select"
          class="h-9 flex-1 min-w-[180px] rounded-md border border-border bg-card px-2 text-sm"
          @change="onModelChange(slot.slotId, ($event.target as HTMLSelectElement).value)"
        >
          <option
            v-if="!entryBySlotId[slot.slotId]"
            :value="slot.modelId"
          >
            {{ slot.modelId }} (custom)
          </option>
          <optgroup v-for="group in modelGroups" :key="group.vendor" :label="group.vendor">
            <option
              v-for="entry in group.models"
              :key="entry.key"
              :value="entry.key"
            >
              {{ entry.model.label }}
            </option>
          </optgroup>
        </select>

        <!-- Provider auto-resolves to the first registry provider offering the
             model; editable only when several providers offer it. -->
        <select
          :value="slot.provider"
          data-testid="provider-select"
          class="h-9 max-w-[220px] rounded-md border border-border bg-card px-2 text-sm"
          :disabled="isProviderLocked(slot)"
          :title="isProviderLocked(slot) ? 'Only one provider offers this model' : 'Provider offering this model'"
          @change="onProviderChange(slot.slotId, asProviderId(($event.target as HTMLSelectElement).value))"
        >
          <option
            v-for="p in providersForSlot(slot)"
            :key="p"
            :value="p"
          >
            {{ providerLabels[p] ?? p }}
          </option>
        </select>
        <input
          :value="slot.temperature ?? defaultTemperature"
          type="number"
          data-testid="slot-temperature"
          class="h-9 w-20 rounded-md border border-border bg-card px-2 text-sm"
          :min="TEMPERATURE_MIN"
          :max="TEMPERATURE_MAX"
          step="0.1"
          :aria-label="`Temperature for ${entryBySlotId[slot.slotId]?.model.label ?? slot.modelId}`"
          title="Temperature — clear to inherit the default from Generation"
          @change="onTemperatureChange(slot.slotId, ($event.target as HTMLInputElement).value)"
        />
        <UiBadge
          :variant="providerStore.isProviderConfigured(slot.provider) ? 'success' : 'warning'"
        >
          {{ providerStore.isProviderConfigured(slot.provider) ? 'Ready' : 'No key' }}
        </UiBadge>
        <UiButton
          v-if="providerStore.selectedModels.length > 1"
          variant="ghost"
          size="sm"
          @click="providerStore.removeSlot(slot.slotId)"
        >
          <Trash2 class="h-4 w-4" />
        </UiButton>
      </div>
    </div>
  </UiCard>
</template>
