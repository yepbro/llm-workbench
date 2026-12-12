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

  it('attached file content is included in the input token estimate', async () => {
    const promptStore = usePromptStore()
    promptStore.attachedFiles = [
      { id: 'f1', name: 'doc.md', label: 'doc', content: 'payload '.repeat(200) },
    ]

    const { runAll } = useCompareRunner()
    await runAll()

    const { estimateTokens } = useCostCalculator()
    const expected = estimateTokens(promptStore.interpolatedSystemPrompt + promptStore.interpolatedUserMessage)
    const inputTokens = promptStore.responses[0]?.metrics.inputTokens ?? 0
    expect(inputTokens).toBe(expected)
    // The file payload is counted (strictly more than prompts alone).
    expect(inputTokens).toBeGreaterThan(estimateTokens(promptStore.interpolatedSystemPrompt))
  })

  it('runBulkDataset composes attached files into rows and the judge input', async () => {
    streamCompletion.mockImplementation(async (_req, handlers) => {
      handlers.onChunk('ok')
      handlers.onDone()
    })

    const promptStore = usePromptStore()
    promptStore.attachedFiles = [{ id: 'f1', name: 'doc.md', label: 'doc', content: 'file body' }]
    promptStore.judge = {
      enabled: true,
      provider: 'zai',
      modelId: 'glm-5.3-flash',
      scale: 5,
      passThreshold: 3,
      rubrics: [{ id: 'r1', name: 'Accuracy', description: 'Correctness', enabled: true }],
    }

    const { runBulkDataset } = useCompareRunner()
    await runBulkDataset({
      rows: [{ topic: 'quantum' }],
      mapping: { topic: 'topic' },
    })

    // The row request carries the labeled file section alongside <data>.
    const rowReq = streamCompletion.mock.calls[0]?.[0] as { userPrompt?: string }
    expect(rowReq?.userPrompt).toContain('<doc>\nfile body\n</doc>')

    // The judge input rides the same composed message (2nd call = evaluator).
    const judgeReq = streamCompletion.mock.calls[1]?.[0] as { systemPrompt?: string, userPrompt?: string }
    expect(judgeReq?.systemPrompt).toMatch(/LLM-as-a-Judge/i)
    expect(judgeReq?.userPrompt).toContain('file body')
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

  describe('retrySlot', () => {
    const failedResponse = () => ({
      slotId: 'slot-1',
      provider: 'zai' as const,
      modelId: 'glm-5.3-flash',
      content: '',
      status: 'error' as const,
      error: 'HTTP 500',
      metrics: { latencyMs: 10, ttftMs: null, inputTokens: 1, outputTokens: 0, costUsd: 0 },
    })

    it('re-runs exactly the failed slot against the current prompts', async () => {
      const providerStore = useProviderStore()
      providerStore.selectedModels = [
        { slotId: 'slot-1', provider: 'zai', modelId: 'glm-5.3-flash' },
        { slotId: 'slot-2', provider: 'openrouter', modelId: 'z-ai/glm-5.3-flash' },
      ]
      const promptStore = usePromptStore()
      promptStore.systemPrompt = 'You are helpful'
      promptStore.userPrompt = 'Hello {{topic}}'
      promptStore.setVariable('topic', 'retry-check')
      promptStore.setResponses([failedResponse(), {
        slotId: 'slot-2',
        provider: 'openrouter',
        modelId: 'z-ai/glm-5.3-flash',
        content: 'ok',
        status: 'done',
        metrics: { latencyMs: 10, ttftMs: 5, inputTokens: 1, outputTokens: 1, costUsd: 0 },
      }])

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'slot-1' })

      expect(streamCompletion).toHaveBeenCalledTimes(1)
      const req = streamCompletion.mock.calls[0]?.[0] as { model?: string, systemPrompt?: string, userPrompt?: string }
      expect(req?.model).toBe('glm-5.3-flash')
      expect(req?.systemPrompt).toBe('You are helpful')
      expect(req?.userPrompt).toContain('retry-check')
      // The failed response is replaced: status done, error cleared, fresh content.
      const retried = promptStore.responses.find(r => r.slotId === 'slot-1')
      expect(retried?.status).toBe('done')
      expect(retried?.error).toBeUndefined()
      expect(retried?.content).toBe('Hello')
      // The untouched slot stays as-is.
      expect(promptStore.responses.find(r => r.slotId === 'slot-2')?.content).toBe('ok')
      expect(promptStore.isRunning).toBe(false)
    })

    it('re-evaluates assertions for the retried slot', async () => {
      const promptStore = usePromptStore()
      promptStore.setResponses([failedResponse()])
      promptStore.assertions = [{ id: 'a1', kind: 'forbiddenSubstring', substring: 'xyz', enabled: true }]

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'slot-1' })

      expect(promptStore.responses[0]?.assertionResults?.[0]?.ruleId).toBe('a1')
      expect(promptStore.responses[0]?.assertionResults?.[0]?.pass).toBe(true)
    })

    it('does not run while a global run is in flight', async () => {
      const promptStore = usePromptStore()
      promptStore.setResponses([failedResponse()])
      promptStore.isRunning = true

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'slot-1' })

      expect(streamCompletion).not.toHaveBeenCalled()
      expect(promptStore.responses[0]?.status).toBe('error')
    })

    it('does not run when the slot status is not error', async () => {
      const promptStore = usePromptStore()
      const ok = { ...failedResponse(), status: 'done' as const, error: undefined, content: 'ok' }
      promptStore.setResponses([ok])

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'slot-1' })

      expect(streamCompletion).not.toHaveBeenCalled()
      expect(promptStore.responses[0]?.content).toBe('ok')
    })

    it('does not run for an unknown slot id', async () => {
      const promptStore = usePromptStore()
      promptStore.setResponses([failedResponse()])

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'missing' })

      expect(streamCompletion).not.toHaveBeenCalled()
    })

    it('marks the slot as error and releases isRunning when the stream throws', async () => {
      const promptStore = usePromptStore()
      promptStore.setResponses([failedResponse()])
      streamCompletion.mockImplementation(async () => {
        throw new Error('Air-gapped mode disables the stream proxy')
      })

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'slot-1' })

      expect(promptStore.isRunning).toBe(false)
      const failed = promptStore.responses[0]
      expect(failed?.status).toBe('error')
      expect(failed?.error).toBe('Air-gapped mode disables the stream proxy')

      // The card is an error slot again — a second retry attempt works.
      streamCompletion.mockImplementation(async (_req, handlers) => {
        handlers.onChunk('recovered')
        handlers.onDone()
      })
      await retrySlot({ slotId: 'slot-1' })
      expect(streamCompletion).toHaveBeenCalledTimes(2)
      expect(promptStore.responses[0]?.status).toBe('done')
      expect(promptStore.responses[0]?.content).toBe('recovered')
    })

    it('never rewrites history — the entry stays from the original run', async () => {
      const promptStore = usePromptStore()
      const { runAll, retrySlot } = useCompareRunner()
      await runAll()
      expect(promptStore.history).toHaveLength(1)

      promptStore.updateResponse('slot-1', { status: 'error', error: 'HTTP 500' })
      await retrySlot({ slotId: 'slot-1' })

      expect(promptStore.history).toHaveLength(1)
      expect(promptStore.history[0]?.responses[0]?.status).toBe('done')
    })

    it('drops stale judge results and cache metrics from the failed attempt', async () => {
      const promptStore = usePromptStore()
      promptStore.setResponses([{
        ...failedResponse(),
        judgeResult: {
          overall: 1,
          pass: false,
          rationale: 'Stale verdict',
          scores: [],
          parseError: 'Judge call failed',
          judgeModelId: 'glm-5.4',
        },
        metrics: { latencyMs: 10, ttftMs: null, inputTokens: 100, outputTokens: 0, costUsd: 0, cachedTokens: 87, promptTokens: 120 },
      }])

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'slot-1' })

      const retried = promptStore.responses[0]
      expect(retried?.judgeResult).toBeUndefined()
      expect(retried?.metrics.cachedTokens).toBeUndefined()
      expect(retried?.metrics.promptTokens).toBeUndefined()
    })

    it('does not restart the judge for the retried slot', async () => {
      streamCompletion
        .mockImplementationOnce(async (_req, handlers) => {
          handlers.onChunk('Candidate answer')
          handlers.onDone()
        })

      const promptStore = usePromptStore()
      promptStore.judge = {
        enabled: true,
        provider: 'zai',
        modelId: 'glm-5.3-flash',
        scale: 5,
        passThreshold: 3,
        rubrics: [{ id: 'r-test', name: 'Accuracy', description: 'Correctness', enabled: true }],
      }
      promptStore.setResponses([failedResponse()])

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'slot-1' })

      // Exactly one stream call — the slot itself, no evaluator request.
      expect(streamCompletion).toHaveBeenCalledTimes(1)
      expect(promptStore.responses[0]?.judgeResult).toBeUndefined()
    })

    it('does not run when the card is done with a judge parse error', async () => {
      const promptStore = usePromptStore()
      promptStore.setResponses([{
        ...failedResponse(),
        status: 'done',
        error: undefined,
        content: 'ok',
        judgeResult: {
          overall: 1,
          pass: false,
          rationale: 'Unparsable',
          scores: [],
          parseError: 'Judge call failed',
          judgeModelId: 'glm-5.4',
        },
      }])

      const { retrySlot } = useCompareRunner()
      await retrySlot({ slotId: 'slot-1' })

      expect(streamCompletion).not.toHaveBeenCalled()
      expect(promptStore.responses[0]?.content).toBe('ok')
    })
  })
})
