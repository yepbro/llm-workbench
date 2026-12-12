<!-- Copyright (c) 2026 llm-workbench contributors. SPDX-License-Identifier: MIT -->

<script setup lang="ts">
import type { ModelResponse } from '~/types/llm'

defineProps<{ responses: ModelResponse[] }>()
const emit = defineEmits<{
  continueWithTool: [payload: { slotId: string, toolName: string, mockResultJson: string, assistantContent: string }]
  continueWithMcp: [payload: { slotId: string, toolName: string, argumentsJson: string, assistantContent: string }]
  retry: [payload: { slotId: string }]
}>()

const gridClass = computed(() => {
  return (count: number) => {
    if (count <= 1) return 'grid-cols-1'
    if (count === 2) return 'grid-cols-1 lg:grid-cols-2'
    return 'grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'
  }
})
</script>

<template>
  <div class="space-y-4">
    <div
      class="grid gap-4"
      :class="gridClass(responses.length)"
    >
      <PlaygroundResponseCard
        v-for="response in responses"
        :key="response.slotId"
        :response="response"
        @continue-with-tool="emit('continueWithTool', $event)"
        @continue-with-mcp="emit('continueWithMcp', $event)"
        @retry="emit('retry', $event)"
      />
    </div>
    <PlaygroundResponseDiff :responses="responses" />
  </div>
</template>
