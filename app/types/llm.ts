// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ModelConfig, ProviderId } from '~/config/providers'

/** Provider and model shapes are derived from the local registry (app/config/providers.ts). */
export type { ModelConfig as ProviderModel, ProviderId }

export interface SelectedModel {
  slotId: string
  provider: ProviderId
  modelId: string
  /** Per-slot temperature override; falls back to the global default. */
  temperature?: number
}

export interface StreamMetrics {
  latencyMs: number
  ttftMs: number | null
  inputTokens: number
  outputTokens: number
  costUsd: number
  /** Absolute prompt tokens served from cache, when the provider reports them. */
  cachedTokens?: number
  /** Provider-reported real prompt tokens; only sharpens the cache-share denominator, never replaces `inputTokens`. */
  promptTokens?: number
}

export type StreamStatus = 'idle' | 'streaming' | 'done' | 'error' | 'cancelled'

export interface McpInspection {
  serverId: string
  serverName: string
  toolName: string
  argumentsJson: string
  resultJson: string
  error?: string
  durationMs: number
}

export interface ModelResponse {
  slotId: string
  provider: ProviderId
  modelId: string
  content: string
  status: StreamStatus
  metrics: StreamMetrics
  /** Resolved sampling temperature actually sent with the request (undefined on pre-existing history). */
  temperature?: number
  error?: string
  assertionResults?: AssertionResult[]
  mcpInspection?: McpInspection
  judgeResult?: JudgeResult
}

export type JudgeScale = 5 | 10

export interface JudgeRubric {
  id: string
  name: string
  description: string
  enabled?: boolean
}

export interface JudgeConfig {
  enabled: boolean
  provider: ProviderId
  modelId: string
  scale: JudgeScale
  /** Minimum overall (and per-rubric) score to count as pass. */
  passThreshold?: number
  rubrics: JudgeRubric[]
}

export interface JudgeRubricScore {
  rubricId: string
  name: string
  score: number
  rationale: string
}

export interface JudgeResult {
  overall: number
  pass: boolean
  rationale: string
  scores: JudgeRubricScore[]
  parseError?: string
  latencyMs?: number
  costUsd?: number
  judgeModelId?: string
}

export interface JudgeAggregate {
  modelId: string
  count: number
  scoredCount: number
  meanScore: number | null
  passRate: number | null
  meanLatencyMs: number | null
  estimatedCostUsd: number | null
}

export type AssertionKind = 'jsonValid' | 'jsonSchema' | 'forbiddenSubstring' | 'length'
export type LengthUnit = 'characters' | 'words' | 'tokens'
export type AssertionSummary = 'pass' | 'fail' | 'none'

export interface AssertionRule {
  id: string
  kind: AssertionKind
  substring?: string
  schemaJson?: string
  min?: number
  max?: number
  unit?: LengthUnit
  enabled?: boolean
}

export interface AssertionResult {
  ruleId: string
  kind: AssertionKind
  pass: boolean
  message: string
}

export interface PromptVariables {
  [key: string]: string
}

export interface GenerationParams {
  temperature?: number
  topP?: number
  maxTokens?: number
}

export interface PromptFileData {
  name?: string
  tags?: string[]
  model?: string
  provider?: ProviderId
  generation?: GenerationParams
  variables: PromptVariables
  systemPrompt: string
  userPrompt: string
  /** Reference data appended after the user prompt at run time. */
  userData?: string
}

/** A text file attached under User Data; its content is embedded verbatim. */
export interface AttachedFile {
  id: string
  /** Original file name (display + default label source). */
  name: string
  /** Tag name wrapping the content in a top-level section alongside `<rules>`/`<data>`. */
  label: string
  /** Raw file content, embedded byte-faithfully — never interpolated. */
  content: string
}

export interface PromptRevision {
  version: number
  systemPrompt: string
  userPrompt: string
  variables: PromptVariables
  generation?: GenerationParams
  savedAt: string
  userData?: string
  attachedFiles?: AttachedFile[]
}

export interface PromptSnapshot {
  id: string
  label: string
  source: 'saved' | 'revision' | 'history'
  systemPrompt: string
  userPrompt: string
  variables: PromptVariables
  userData?: string
  attachedFiles?: AttachedFile[]
}

export interface SavedPrompt {
  id: string
  name: string
  systemPrompt: string
  userPrompt: string
  tags: string[]
  version: number
  createdAt: string
  updatedAt: string
  variables: PromptVariables
  model?: string
  provider?: ProviderId
  generation?: GenerationParams
  revisions: PromptRevision[]
  userData?: string
  attachedFiles?: AttachedFile[]
}

export interface ExecutionHistoryEntry {
  id: string
  systemPrompt: string
  userPrompt: string
  variables: PromptVariables
  models: SelectedModel[]
  userData?: string
  attachedFiles?: AttachedFile[]
  responses: ModelResponse[]
  createdAt: string
  assertionSummary?: AssertionSummary
}

export interface StreamRequest {
  provider: ProviderId
  model: string
  systemPrompt: string
  userPrompt: string
  apiKey?: string
  ollamaUrl?: string
  lmStudioUrl?: string
  /** Sampling temperature (0–2). Defaults applied in the provider builder. */
  temperature?: number
  /** Max output tokens. Anthropic requires this; others map to provider equivalents. */
  maxTokens?: number
  /**
   * Stable per-conversation session id. Sent as the provider's `sessionHeader`
   * (e.g. OpenCode Go `x-opencode-session`) when the registry defines one.
   */
  sessionId?: string
  /** MCP tools converted per provider in buildProviderRequest. */
  mcpTools?: Array<{
    name: string
    description?: string
    inputSchema?: Record<string, unknown>
    serverId?: string
    serverName?: string
  }>
}
