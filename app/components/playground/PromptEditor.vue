<!-- Copyright (c) 2026 llm-workbench contributors. SPDX-License-Identifier: MIT -->

<script setup lang="ts">
import { Paperclip, Trash2 } from '@lucide/vue'
import { MAX_ATTACHED_FILE_BYTES, type RejectedFile } from '~/lib/attachedFiles'

const promptStore = usePromptStore()

const fileInput = ref<HTMLInputElement | null>(null)
const warnings = ref<string[]>([])

watch(
  () => [promptStore.systemPrompt, promptStore.userPrompt, promptStore.userData],
  () => promptStore.syncVariablesFromPrompts(),
  { immediate: true },
)

async function onFilesSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = Array.from(input.files ?? [])
  input.value = ''
  if (!picked.length) return
  const { rejected } = await promptStore.addFiles(picked)
  warnings.value = describeRejected(rejected)
}

function describeRejected(rejected: RejectedFile[]): string[] {
  return rejected.map(r => `${r.name}: ${r.reason}`)
}
</script>

<template>
  <div class="space-y-4">
    <div>
      <UiLabel class="mb-1.5 block">System Prompt</UiLabel>
      <UiTextarea
        v-model="promptStore.systemPrompt"
        placeholder="You are a helpful assistant..."
        :rows="3"
      />
    </div>
    <div>
      <UiLabel class="mb-1.5 block">User Prompt</UiLabel>
      <UiTextarea
        v-model="promptStore.userPrompt"
        placeholder="Write your prompt with {{variables}}..."
        :rows="6"
      />
      <p class="mt-1.5 text-xs text-muted-foreground">
        Use <code class="rounded bg-muted px-1">{<!-- -->{variable_name}}</code> for dynamic variables.
      </p>
    </div>
    <div>
      <UiLabel class="mb-1.5 block">User Data</UiLabel>
      <UiTextarea
        v-model="promptStore.userData"
        placeholder="Reference data for the prompt — supports {{variables}}..."
        :rows="4"
      />
      <p class="mt-1.5 text-xs text-muted-foreground">
        Same <code class="rounded bg-muted px-1">{<!-- -->{variable_name}}</code> dynamic variables as the prompts; appended to the user message on Run.
      </p>

      <div class="mt-3">
        <UiLabel class="mb-1.5 block">Attached files</UiLabel>
        <input
          ref="fileInput"
          type="file"
          accept=".txt,.md,.markdown,text/plain,text/markdown"
          multiple
          class="hidden"
          @change="onFilesSelected"
        >
        <UiButton
          variant="outline"
          size="sm"
          @click="fileInput?.click()"
        >
          <Paperclip class="mr-1 h-4 w-4" />
          Attach files
        </UiButton>
        <p class="mt-1 text-xs text-muted-foreground">
          Text or Markdown up to {{ MAX_ATTACHED_FILE_BYTES / 1024 }} KB; each file becomes its own labeled section alongside the rules and data blocks.
        </p>
        <ul v-if="warnings.length" aria-live="polite" class="mt-2 space-y-1">
          <li v-for="(warning, index) in warnings" :key="`warning-${index}`" class="text-xs text-amber-500">
            {{ warning }}
          </li>
        </ul>
        <ul v-if="promptStore.attachedFiles.length" class="mt-2 space-y-2">
          <li
            v-for="file in promptStore.attachedFiles"
            :key="file.id"
            class="flex items-center gap-2"
          >
            <span class="w-40 truncate text-xs text-muted-foreground" :title="file.name">{{ file.name }}</span>
            <UiInput
              :model-value="file.label"
              :aria-label="`Label for ${file.name}`"
              class="h-8 flex-1"
              placeholder="tag name"
              @update:model-value="promptStore.updateFileLabel(file.id, String($event))"
            />
            <span class="whitespace-nowrap text-xs text-muted-foreground">{{ file.content.length }} chars</span>
            <UiButton
              variant="ghost"
              size="sm"
              :aria-label="`Remove ${file.name}`"
              @click="promptStore.removeFile(file.id)"
            >
              <Trash2 class="h-4 w-4" />
            </UiButton>
          </li>
        </ul>
        <UiButton
          v-if="promptStore.attachedFiles.length"
          variant="ghost"
          size="sm"
          class="mt-2"
          @click="promptStore.clearFiles()"
        >
          Clear all files
        </UiButton>
        <p v-if="promptStore.attachedFiles.length" class="mt-1.5 text-xs text-muted-foreground">
          Each label becomes a tag; the file content is included as-is (variables inside files are not replaced).
        </p>
      </div>
    </div>
  </div>
</template>
