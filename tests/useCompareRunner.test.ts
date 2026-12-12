// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { useCompareRunner } from '../app/composables/useCompareRunner'
import { useCostCalculator } from '../app/composables/useCostCalculator'
import { findModel } from '../app/config/providers'
import { usePromptStore } from '../app/stores/usePromptStore'
import { useProviderStore } from '../app/stores/useProviderStore'

const streamCompletion = vi.fn()

vi.stubGlobal('useLLMStream', () => ({ streamCompletion }))
vi.stubGlobal('useCostCalculator', useCostCalculator)

describe('useCompareRunner', () => {
  beforeEach(() => {
    setActivePinia(createTestingPinia({ stubActions: false, createSpy: vi.fn }))
    streamCompletion.mockReset()
    streamCompletion.mockImplementation(async (_req, handlers) => {
      handlers.onChunk('Hello')
      handlers.onFirstToken(12)
      handlers.onDone()
    })

    const providerStore = useProviderStore()
    providerStore.selectedModels = [
      { slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash' },
    ]
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('runAll creates responses and streams completions', async () => {
    const promptStore = usePromptStore()
    promptStore.generation = { temperature: 0.25, maxTokens: 300 }
    const { runAll, canRun } = useCompareRunner()

    expect(canRun.value).toBe(true)
    await runAll()

    expect(streamCompletion).toHaveBeenCalledTimes(1)
    expect(streamCompletion.mock.calls[0]?.[0]).toMatchObject({
      temperature: 0.25,
      maxTokens: 300,
    })
    expect(promptStore.responses).toHaveLength(1)
    expect(promptStore.responses[0]?.content).toBe('Hello')
    expect(promptStore.responses[0]?.status).toBe('done')
    expect(promptStore.isRunning).toBe(false)
    expect(promptStore.history).toHaveLength(1)
  })

  it('resolves candidate cost from the general pool (no judge override on candidate runs)', async () => {
    const { runAll } = useCompareRunner()
    await runAll()

    const promptStore = usePromptStore()
    const response = promptStore.responses[0]
    const { calculateCost, estimateTokens } = useCostCalculator()
    const expected = calculateCost(
      findModel('glm-5.3-flash', 'zai'),
      estimateTokens(promptStore.interpolatedSystemPrompt + promptStore.interpolatedUserMessage),
      estimateTokens('Hello'),
    )
    expect(response?.metrics.costUsd).toBeCloseTo(expected, 10)
  })

  it('records the resolved temperature on the response (global default path)', async () => {
    const promptStore = usePromptStore()
    promptStore.generation = { temperature: 0.25, maxTokens: 300 }
    const { runAll } = useCompareRunner()
    await runAll()

    expect(promptStore.responses[0]?.temperature).toBe(0.25)
  })

  it('records the slot temperature override over the global default', async () => {
    const providerStore = useProviderStore()
    providerStore.selectedModels = [
      { slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash', temperature: 1.3 },
    ]
    const promptStore = usePromptStore()
    promptStore.generation = { temperature: 0.25, maxTokens: 300 }

    const { runAll } = useCompareRunner()
    await runAll()

    expect(promptStore.responses[0]?.temperature).toBe(1.3)
    expect(streamCompletion.mock.calls[0]?.[0]).toMatchObject({ temperature: 1.3 })
  })

  it('clamps an out-of-range slot override to the resolved request value', async () => {
    const providerStore = useProviderStore()
    providerStore.selectedModels = [
      { slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash', temperature: 9 },
    ]
    const promptStore = usePromptStore()

    const { runAll } = useCompareRunner()
    await runAll()

    expect(streamCompletion.mock.calls[0]?.[0]).toMatchObject({ temperature: 2 })
    expect(promptStore.responses[0]?.temperature).toBe(2)
  })

  it('carries provider-reported cache hits onto the response metrics', async () => {
    streamCompletion.mockImplementation(async (_req, handlers) => {
      handlers.onChunk('Hello')
      handlers.onUsage({ cachedTokens: 87, promptTokens: 120 })
      handlers.onDone()
    })

    const promptStore = usePromptStore()
    const { runAll } = useCompareRunner()
    await runAll()

    expect(promptStore.responses[0]?.metrics.cachedTokens).toBe(87)
    expect(promptStore.responses[0]?.metrics.promptTokens).toBe(120)
    // The provider's real prompt tokens never replace the estimated inputTokens.
    expect(promptStore.responses[0]?.metrics.inputTokens).toBeGreaterThan(0)
  })

  it('keeps the earlier promptTokens when a later usage omits it', async () => {
    streamCompletion.mockImplementation(async (_req, handlers) => {
      handlers.onChunk('Hello')
      handlers.onUsage({ cachedTokens: 87, promptTokens: 120 })
      handlers.onUsage({ cachedTokens: 90 })
      handlers.onDone()
    })

    const promptStore = usePromptStore()
    const { runAll } = useCompareRunner()
    await runAll()

    expect(promptStore.responses[0]?.metrics.cachedTokens).toBe(90)
    expect(promptStore.responses[0]?.metrics.promptTokens).toBe(120)
  })

  it('stopAll aborts in-flight streaming', async () => {
    let release!: () => void
    streamCompletion.mockImplementation((_req, _handlers, signal?: AbortSignal) => new Promise<void>((resolve) => {
      release = resolve
      signal?.addEventListener('abort', () => resolve())
    }))

    const promptStore = usePromptStore()
    const { runAll, stopAll } = useCompareRunner()

    const running = runAll()
    // Let runAll set up responses / controllers
    await Promise.resolve()
    await Promise.resolve()

    expect(promptStore.isRunning).toBe(true)
    stopAll()
    expect(promptStore.isRunning).toBe(false)
    expect(promptStore.responses[0]?.status).toBe('cancelled')

    release()
    await running

    expect(promptStore.responses[0]?.status).toBe('cancelled')
    expect(promptStore.history).toHaveLength(0)
  })

  it('continueWithTool builds a tool follow-up prompt and streams', async () => {
    const promptStore = usePromptStore()
    promptStore.systemPrompt = 'You are helpful'
    promptStore.userPrompt = 'What is the weather?'
    promptStore.setResponses([{
      slotId: 'slot-1',
      provider: 'zai',
      modelId: 'glm-5.3-flash',
      content: '{"name":"get_weather","arguments":{"city":"Madrid"}}',
      status: 'done',
      metrics: { latencyMs: 10, ttftMs: 5, inputTokens: 1, outputTokens: 1, costUsd: 0 },
    }])

    // Optional: registered tools do not gate continueWithTool
    promptStore.toolSignatures = [{ id: 't1', name: 'get_weather', description: 'Weather lookup' }]

    const { continueWithTool } = useCompareRunner()
    await continueWithTool({
      slotId: 'slot-1',
      toolName: 'get_weather',
      mockResultJson: '{"temp":22}',
      assistantContent: '{"name":"get_weather","arguments":{"city":"Madrid"}}',
    })

    expect(streamCompletion).toHaveBeenCalledTimes(1)
    const request = streamCompletion.mock.calls[0]?.[0]
    expect(request?.systemPrompt).toBe('You are helpful')
    expect(request?.userPrompt).toContain('Tool (get_weather)')
    expect(request?.userPrompt).toContain('"temp":22')
    expect(promptStore.responses[0]?.content).toBe('Hello')
    expect(promptStore.responses[0]?.status).toBe('done')
    expect(promptStore.isRunning).toBe(false)
  })

  it('continueWithMcp runs a live tool then continues the slot', async () => {
    const { useMcpStore } = await import('../app/stores/useMcpStore')
    const runtime = await import('~/lib/mcp/runtime')
    vi.spyOn(runtime, 'callMcpTool').mockResolvedValue('{"temp":22}')

    const mcpStore = useMcpStore()
    mcpStore.statusChecked = true
    mcpStore.capabilities = { stdio: false, httpProxy: false }
    mcpStore.servers = [{
      id: 's1',
      name: 'Weather',
      enabled: true,
      transport: 'http',
      url: 'http://127.0.0.1:9/mcp',
    }]
    mcpStore.tools = [{ name: 'get_weather', serverId: 's1', serverName: 'Weather' }]

    const promptStore = usePromptStore()
    promptStore.setResponses([{
      slotId: 'slot-1',
      provider: 'zai',
      modelId: 'glm-5.3-flash',
      content: '{"name":"get_weather","arguments":{"city":"Madrid"}}',
      status: 'done',
      metrics: { latencyMs: 10, ttftMs: 5, inputTokens: 1, outputTokens: 1, costUsd: 0 },
    }])

    const { continueWithMcp } = useCompareRunner()
    await continueWithMcp({
      slotId: 'slot-1',
      toolName: 'get_weather',
      argumentsJson: '{"city":"Madrid"}',
      assistantContent: '{"name":"get_weather","arguments":{"city":"Madrid"}}',
    })

    expect(runtime.callMcpTool).toHaveBeenCalled()
    expect(promptStore.responses[0]?.mcpInspection?.resultJson).toContain('temp')
    expect(streamCompletion).toHaveBeenCalled()
    const request = streamCompletion.mock.calls[0]?.[0]
    expect(request?.userPrompt).toContain('Tool (get_weather)')
  })

  it('clearBulkResults resets bulk state', async () => {
    const { bulkResults, bulkProgress, bulkJudgeAggregates, clearBulkResults } = useCompareRunner()
    bulkResults.value = [{
      index: 0,
      variables: {},
      status: 'done',
      models: [],
    }]
    bulkProgress.value = 'Finished 1 rows'
    bulkJudgeAggregates.value = [{
      modelId: 'glm-5.3-flash',
      count: 1,
      scoredCount: 1,
      meanScore: 4,
      passRate: 1,
      meanLatencyMs: 10,
      estimatedCostUsd: 0.01,
    }]
    clearBulkResults()
    expect(bulkResults.value).toEqual([])
    expect(bulkProgress.value).toBe('')
    expect(bulkJudgeAggregates.value).toEqual([])
  })

  it('runAll scores responses when LLM judge is enabled', async () => {
    streamCompletion
      .mockImplementationOnce(async (_req, handlers) => {
        handlers.onChunk('Candidate answer')
        handlers.onDone()
      })
      .mockImplementationOnce(async (_req, handlers) => {
        handlers.onChunk(JSON.stringify({
          scores: [{ rubricId: 'r-test', score: 5, rationale: 'Great' }],
          overall: 5,
          rationale: 'Excellent',
        }))
        handlers.onDone()
      })

    const promptStore = usePromptStore()
    promptStore.judge = {
      enabled: true,
      provider: 'zai',
      modelId: 'glm-5.3-flash',
      scale: 5,
      passThreshold: 3,
      rubrics: [{
        id: 'r-test',
        name: 'Accuracy',
        description: 'Correctness',
        enabled: true,
      }],
    }

    const { runAll } = useCompareRunner()
    await runAll()

    expect(streamCompletion).toHaveBeenCalledTimes(2)
    const judgeReq = streamCompletion.mock.calls[1]?.[0]
    expect(judgeReq?.systemPrompt).toMatch(/LLM-as-a-Judge/i)
    // With no input/question variable the judge input is the tagged composition.
    expect(judgeReq?.userPrompt).toContain('<rules>\nExplain quantum computing')
    expect(promptStore.responses[0]?.judgeResult?.overall).toBe(5)
    expect(promptStore.responses[0]?.judgeResult?.pass).toBe(true)
  })

  it('resolves judge-call cost from the judge catalog for judge-only models', async () => {
    streamCompletion
      .mockImplementationOnce(async (_req, handlers) => {
        handlers.onChunk('Candidate answer')
        handlers.onDone()
      })
      .mockImplementationOnce(async (_req, handlers) => {
        handlers.onChunk(JSON.stringify({
          scores: [{ rubricId: 'r-test', score: 5, rationale: 'Great' }],
          overall: 5,
          rationale: 'Excellent',
        }))
        handlers.onDone()
      })

    const promptStore = usePromptStore()
    promptStore.judge = {
      enabled: true,
      provider: 'zai',
      // Judge-catalog-only id — absent from the general pool, so a plain
      // findModel lookup would zero the cost.
      modelId: 'glm-5.4',
      scale: 5,
      passThreshold: 3,
      rubrics: [{ id: 'r-test', name: 'Accuracy', description: 'Correctness', enabled: true }],
    }

    const { runAll } = useCompareRunner()
    await runAll()

    const judgeResult = promptStore.responses[0]?.judgeResult
    expect(judgeResult?.overall).toBe(5)
    expect(judgeResult?.costUsd).toBeGreaterThan(0)
  })

  it('skips judge when disabled so assertions-only paths stay intact', async () => {
    const promptStore = usePromptStore()
    promptStore.judge.enabled = false
    promptStore.assertions = [{ id: 'a1', kind: 'forbiddenSubstring', substring: 'xyz', enabled: true }]

    const { runAll } = useCompareRunner()
    await runAll()

    expect(streamCompletion).toHaveBeenCalledTimes(1)
    expect(promptStore.responses[0]?.judgeResult).toBeUndefined()
    expect(promptStore.responses[0]?.assertionResults?.[0]?.pass).toBe(true)
  })

  it('records judge failure when the evaluator call errors', async () => {
    streamCompletion
      .mockImplementationOnce(async (_req, handlers) => {
        handlers.onChunk('Candidate')
        handlers.onDone()
      })
      .mockImplementationOnce(async (_req, handlers) => {
        handlers.onError(new Error('judge down'))
      })

    const promptStore = usePromptStore()
    promptStore.judge = {
      enabled: true,
      provider: 'zai',
      modelId: 'glm-5.3-flash',
      scale: 5,
      passThreshold: 3,
      rubrics: [{ id: 'r1', name: 'Accuracy', description: 'x', enabled: true }],
    }

    const { runAll } = useCompareRunner()
    await runAll()

    expect(promptStore.responses[0]?.judgeResult?.parseError).toMatch(/judge down/i)
    expect(promptStore.responses[0]?.judgeResult?.pass).toBe(false)
  })

  it('returns a structured error when judge has no enabled rubrics', async () => {
    streamCompletion.mockImplementationOnce(async (_req, handlers) => {
      handlers.onChunk('Candidate')
      handlers.onDone()
    })

    const promptStore = usePromptStore()
    promptStore.judge = {
      enabled: true,
      provider: 'zai',
      modelId: 'glm-5.3-flash',
      scale: 5,
      rubrics: [{ id: 'r1', name: 'Accuracy', description: 'x', enabled: false }],
    }

    const { runAll } = useCompareRunner()
    await runAll()

    expect(streamCompletion).toHaveBeenCalledTimes(1)
    expect(promptStore.responses[0]?.judgeResult?.parseError).toMatch(/no rubrics/i)
  })

  it('skips the evaluator stream when the judge provider has no key', async () => {
    streamCompletion.mockImplementationOnce(async (_req, handlers) => {
      handlers.onChunk('Candidate')
      handlers.onDone()
    })

    const providerStore = useProviderStore()
    const promptStore = usePromptStore()
    // Air-gapped mode makes every cloud provider (incl. the judge) unconfigured.
    providerStore.setAirGapped(true)
    promptStore.judge = {
      enabled: true,
      provider: 'openrouter',
      modelId: 'z-ai/glm-5.3-flash',
      scale: 5,
      rubrics: [{ id: 'r1', name: 'Accuracy', description: 'x', enabled: true }],
    }

    const { runAll } = useCompareRunner()
    await runAll()

    expect(streamCompletion).toHaveBeenCalledTimes(1)
    expect(promptStore.responses[0]?.judgeResult?.parseError).toMatch(/not configured/i)
  })

  it('runBulkDataset scores each row when judge is enabled', async () => {
    streamCompletion
      .mockImplementationOnce(async (_req, handlers) => {
        handlers.onChunk('Answer A')
        handlers.onDone()
      })
      .mockImplementationOnce(async (_req, handlers) => {
        handlers.onChunk(JSON.stringify({
          scores: [{ rubricId: 'r-bulk', score: 4, rationale: 'ok' }],
          overall: 4,
          rationale: 'Fine',
        }))
        handlers.onDone()
      })

    const promptStore = usePromptStore()
    promptStore.userPrompt = 'Q {{topic}}'
    promptStore.judge = {
      enabled: true,
      provider: 'zai',
      modelId: 'glm-5.3-flash',
      scale: 5,
      passThreshold: 3,
      rubrics: [{ id: 'r-bulk', name: 'Accuracy', description: 'x', enabled: true }],
    }

    const { runBulkDataset, bulkResults, bulkJudgeAggregates } = useCompareRunner()
    await runBulkDataset({
      rows: [{ topic: 'quantum' }],
      mapping: { topic: 'topic' },
    })

    expect(bulkResults.value[0]?.models[0]?.judgeOverall).toBe(4)
    expect(bulkResults.value[0]?.models[0]?.judgePass).toBe(true)
    expect(bulkResults.value[0]?.models[0]?.content).toBeUndefined()
    expect(bulkJudgeAggregates.value[0]?.meanScore).toBe(4)
  })

  it('runAll appends interpolated User Data to the user message', async () => {
    const promptStore = usePromptStore()
    promptStore.userData = 'Context: {{dataset}}'
    promptStore.setVariable('dataset', 'wiki')

    const { runAll } = useCompareRunner()
    await runAll()

    const req = streamCompletion.mock.calls[0]?.[0] as { userPrompt?: string }
    expect(req?.userPrompt).toContain('<data>\nContext: wiki\n</data>')
    // Store value stays raw (interpolation happens only in the request).
    expect(promptStore.userData).toBe('Context: {{dataset}}')
  })

  it('runBulkDataset interpolates row variables inside User Data', async () => {
    const promptStore = usePromptStore()
    promptStore.userData = 'Doc: {{doc}}'

    const { runBulkDataset } = useCompareRunner()
    await runBulkDataset({
      rows: [{ topic: 'quantum', doc: 'wiki-a' }, { topic: 'other', doc: '   ' }],
      mapping: { topic: 'topic', doc: 'doc' },
    })

    const first = streamCompletion.mock.calls[0]?.[0] as { userPrompt?: string }
    const second = streamCompletion.mock.calls[1]?.[0] as { userPrompt?: string }
    // Row variables interpolate inside User Data.
    expect(first?.userPrompt).toContain('Doc: wiki-a')
    expect(second?.userPrompt).toContain('Doc:')
    expect(second?.userPrompt).not.toContain('wiki-a')
  })

  it('runAll uses the per-slot temperature with the global default as fallback', async () => {
    const promptStore = usePromptStore()
    promptStore.generation = { temperature: 0.7, maxTokens: 4096 }
    const providerStore = useProviderStore()
    providerStore.selectedModels = [
      { slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash', temperature: 0.15 },
      { slotId: 'slot-2', provider: 'openrouter', modelId: 'z-ai/glm-5.3-flash' },
    ]

    const { runAll } = useCompareRunner()
    await runAll()

    const first = streamCompletion.mock.calls[0]?.[0] as { temperature?: number }
    const second = streamCompletion.mock.calls[1]?.[0] as { temperature?: number }
    expect(first?.temperature).toBe(0.15)
    expect(second?.temperature).toBe(0.7)
  })
})
