// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

export default defineNuxtPlugin(async () => {
  const provider = useProviderStore()
  const promptStore = usePromptStore()
  provider.migrateLegacyStorage()
  provider.sanitizeSlots()
  promptStore.sanitizeJudge()
})
