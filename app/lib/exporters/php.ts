// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ExportOptions } from './types'
import { chatEndpoint, phpAuthLine, phpExtraHeaderLines, sampling } from './shared'

export function exportPhp(opts: ExportOptions): string {
  const { temperature, maxTokens } = sampling(opts)
  const url = chatEndpoint(opts.provider, opts)

  const payload: Record<string, unknown> = opts.provider === 'ollama'
    ? {
        model: opts.model,
        messages: [
          { role: 'system', content: opts.systemPrompt },
          { role: 'user', content: opts.userPrompt },
        ],
        options: { temperature, num_predict: maxTokens },
        stream: true,
      }
    : {
        model: opts.model,
        messages: [
          { role: 'system', content: opts.systemPrompt },
          { role: 'user', content: opts.userPrompt },
        ],
        temperature,
        max_tokens: maxTokens,
        stream: true,
      }

  const body = JSON.stringify(payload, null, 2)
  const authLine = phpAuthLine(opts.provider)
  const headerLines = ['    \'Content-Type: application/json\',']
  if (authLine) headerLines.push(authLine)
  headerLines.push(...phpExtraHeaderLines(opts.provider))
  const headers = `[
${headerLines.join('\n')}
]`

  return `<?php

$ch = curl_init('${url}');
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_HTTPHEADER => ${headers},
    CURLOPT_POSTFIELDS => '${body.replace(/'/g, "\\'")}',
    CURLOPT_RETURNTRANSFER => false,
    CURLOPT_WRITEFUNCTION => function ($ch, $data) {
        echo $data;
        return strlen($data);
    },
]);

curl_exec($ch);
curl_close($ch);`
}
