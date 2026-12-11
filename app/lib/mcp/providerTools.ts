// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { McpToolDefinition } from './types'

function parametersOf(tool: McpToolDefinition): Record<string, unknown> {
  return tool.inputSchema ?? { type: 'object', properties: {} }
}

function openaiStyle(tools: McpToolDefinition[]) {
  return tools.map(tool => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description ?? '',
      parameters: parametersOf(tool),
    },
  }))
}

/** Convert MCP tools into the openai-style JSON expected on the chat request. */
export function toProviderToolDefinitions(
  tools: McpToolDefinition[],
): unknown[] | Record<string, unknown>[] {
  if (tools.length === 0) return []
  return openaiStyle(tools)
}

export function applyProviderTools(
  body: Record<string, unknown>,
  tools: McpToolDefinition[] | undefined,
): Record<string, unknown> {
  if (!tools?.length) return body
  return { ...body, tools: toProviderToolDefinitions(tools) }
}
