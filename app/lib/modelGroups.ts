// Copyright (c) 2026 llm-workbench contributors
// SPDX-License-Identifier: MIT

import type { ProviderModel as ModelConfig, ProviderId } from '~/types/llm'

export interface SelectorModel {
  /** Stable dedupe key (vendor + label) used as the selector option value. */
  key: string
  /** Representative metadata (first registry provider's copy). */
  model: ModelConfig
  /** Providers offering this model, in registry order. */
  providers: ProviderId[]
  /** Provider-specific model id — the same model may use different ids. */
  modelIdByProvider: Record<string, string>
}

export interface ModelGroup {
  vendor: string
  models: SelectorModel[]
}

export type ModelsByProvider = Record<string, readonly ModelConfig[]>

/**
 * Build the deduped, grouped, sorted model list for the Compare selector.
 *
 * - The same model may be offered by several providers, sometimes under a
 *   different API id; entries dedupe by vendor + label and keep a per-provider
 *   id map. Providers are collected in registry order.
 * - Groups (vendors) are sorted alphabetically.
 * - Within a group: models with a known release date come first, newest on
 *   top; models without a date follow, label in reverse alphabetical order.
 */
export function buildModelGroups(
  modelsByProvider: ModelsByProvider,
  providerOrder: readonly ProviderId[],
): ModelGroup[] {
  const byKey = new Map<string, SelectorModel>()
  for (const providerId of providerOrder) {
    for (const model of modelsByProvider[providerId] ?? []) {
      if (!model?.id) continue
      const vendor = model.vendor || providerId
      const key = `${vendor}::${model.label.toLowerCase()}`
      const existing = byKey.get(key)
      if (existing) {
        existing.providers.push(providerId)
        existing.modelIdByProvider[providerId] = model.id
        continue
      }
      byKey.set(key, {
        key,
        model,
        providers: [providerId],
        modelIdByProvider: { [providerId]: model.id },
      })
    }
  }

  const groups = new Map<string, SelectorModel[]>()
  for (const entry of byKey.values()) {
    const vendor = entry.model.vendor || entry.providers[0] || 'Other'
    const bucket = groups.get(vendor) ?? []
    bucket.push(entry)
    groups.set(vendor, bucket)
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([vendor, models]) => ({
      vendor,
      models: models.sort(compareSelectorModels),
    }))
}

function compareSelectorModels(a: SelectorModel, b: SelectorModel): number {
  const aTime = a.model.releasedAt ? Date.parse(a.model.releasedAt) : Number.NaN
  const bTime = b.model.releasedAt ? Date.parse(b.model.releasedAt) : Number.NaN
  const aDated = !Number.isNaN(aTime)
  const bDated = !Number.isNaN(bTime)

  if (aDated && bDated) return bTime - aTime
  if (aDated) return -1
  if (bDated) return 1
  // Undated: reverse alphabetical by label.
  return b.model.label.localeCompare(a.model.label)
}
