// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

const SECRET_KEY_RE = /^(?:[\w-]*api[_-]?key|[\w-]*[_-]key|[\w-]*(?:secret|password|authorization|credential)[\w-]*|(?:access|auth|bearer|refresh|id)[_-]?token)$/i

export function isSecretFrontmatterKey(key: string): boolean {
  return SECRET_KEY_RE.test(key.trim())
}
