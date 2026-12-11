<!-- Copyright (c) 2026 llm-workbench contributors. SPDX-License-Identifier: MIT -->

<script setup lang="ts">
import { Key } from '@lucide/vue'

const providerStore = useProviderStore()
</script>

<template>
  <div class="space-y-4">
    <UiCard class="p-4 border-primary/20 bg-primary/5">
      <div class="flex items-start gap-3">
        <Key class="h-5 w-5 text-primary mt-0.5 shrink-0" />
        <div>
          <p class="text-sm font-medium">Local-first configuration</p>
          <p class="text-xs text-muted-foreground mt-1">
            Providers and models come from app/config/providers.ts (committed).
            API keys come from .env at build time (gitignored).
          </p>
        </div>
      </div>
    </UiCard>

    <div class="grid gap-4 md:grid-cols-2">
      <div>
        <UiLabel class="mb-1.5 block">Ollama URL</UiLabel>
        <UiInput
          :model-value="providerStore.ollamaUrl"
          type="url"
          placeholder="http://localhost:11434"
          @update:model-value="providerStore.setEndpoint('ollama', $event)"
        />
      </div>
      <div>
        <UiLabel class="mb-1.5 block">LM Studio URL</UiLabel>
        <UiInput
          :model-value="providerStore.lmStudioUrl"
          type="url"
          placeholder="http://localhost:1234"
          @update:model-value="providerStore.setEndpoint('lmstudio', $event)"
        />
      </div>
    </div>

    <UiCard class="p-4 space-y-3">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-sm font-medium">100% Offline / Air-gapped</p>
          <p class="text-xs text-muted-foreground mt-1">
            Disables cloud providers and blocks outbound calls to non-localhost endpoints.
          </p>
        </div>
        <label class="flex items-center gap-2 text-sm shrink-0">
          <input
            type="checkbox"
            class="h-4 w-4"
            :checked="providerStore.airGapped"
            @change="providerStore.setAirGapped(($event.target as HTMLInputElement).checked)"
          >
          Enable
        </label>
      </div>
    </UiCard>

    <UiCard v-if="!providerStore.airGapped" class="p-4">
      <UiLabel class="mb-1.5 block">Stream proxy URL (optional)</UiLabel>
      <UiInput
        :model-value="providerStore.streamProxyUrl"
        type="url"
        placeholder="https://your-proxy.example.com/api/stream"
        @update:model-value="providerStore.streamProxyUrl = $event"
      />
      <p class="text-xs text-muted-foreground mt-2">
        Leave empty to call providers directly from the browser.
        Use a proxy only if a provider blocks browser requests.
        A custom proxy receives the full request body, including the provider API key — use one you control.
      </p>
    </UiCard>
  </div>
</template>
