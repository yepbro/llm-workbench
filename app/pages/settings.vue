<!-- Copyright (c) 2026 llm-workbench contributors. SPDX-License-Identifier: MIT -->

<script setup lang="ts">
definePageMeta({ layout: 'default' })
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-2xl font-bold">Settings</h1>
      <p class="text-sm text-muted-foreground">Configure provider endpoints and MCP servers</p>
    </div>
    <SettingsLocalEndpoints />
    <SettingsMcpServerManager />
  </div>
</template>
