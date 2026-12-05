import type {
  MagpieContextResponse,
  MagpieGroupsResponse,
  MagpieMcpUsageResponse,
  MagpieProviderEntry,
  MagpieQuotaEntry,
  MagpieQuotaWindow,
  MagpieStateAgent,
  MagpieStateOption,
  MagpieTraceResponse,
  MagpieTraceRoute,
  NormalizedAgentControl,
  NormalizedCooldownItem,
  NormalizedQuotaCard,
  NormalizedQuotaWindow,
  NormalizedTraceItem,
} from "../models/types"
import { friendlyWindowName } from "../utils/format"

function clampedPercent(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.min(100, Math.max(0, n))
}

export function normalizeQuotaWindow(raw: MagpieQuotaWindow): NormalizedQuotaWindow {
  const usedRaw = Number.isFinite(raw?.used) ? Number(raw.used) : 0
  const remainingPercent = clampedPercent(100 - usedRaw)
  const displayValue =
    raw?.display ||
    (typeof raw?.limit === "number" && raw.limit > 0
      ? `${Math.max(0, Math.round(raw.limit - (raw.limit * usedRaw) / 100))} / ${raw.limit}`
      : undefined)
  return {
    name: raw?.name || "额度",
    displayName: friendlyWindowName(raw?.name || ""),
    remainingPercent,
    usedPercent: clampedPercent(usedRaw),
    resetSecs: typeof raw?.resetSecs === "number" ? raw.resetSecs : undefined,
    resetsAt: raw?.resetsAt,
    displayValue,
    unit: raw?.unit,
    isCredits: Boolean(raw?.credits || raw?.unit === "credits" || raw?.name === "Credits"),
  }
}

function quotaKey(entry: MagpieQuotaEntry): string {
  return `${entry.provider || "unknown"}:${entry.user || entry.name || "default"}`
}

export function sortQuotaCards(cards: NormalizedQuotaCard[]): NormalizedQuotaCard[] {
  return [...cards].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (a.hasRealWindows !== b.hasRealWindows) return a.hasRealWindows ? -1 : 1
    if (a.hasRealWindows && b.hasRealWindows) {
      if (a.isExhausted !== b.isExhausted) return a.isExhausted ? 1 : -1
      if (a.worstRemainingPercent !== b.worstRemainingPercent) {
        return a.worstRemainingPercent - b.worstRemainingPercent
      }
    } else {
      const aHasBalance = Boolean(a.balanceText)
      const bHasBalance = Boolean(b.balanceText)
      if (aHasBalance !== bHasBalance) return aHasBalance ? -1 : 1
    }
    return a.name.localeCompare(b.name, "zh-CN")
  })
}

export function normalizeQuotaCards(
  entries: MagpieQuotaEntry[] | undefined | null,
  pinnedKeys: string[] = []
): NormalizedQuotaCard[] {
  if (!Array.isArray(entries)) return []
  const pinned = new Set(pinnedKeys)
  const cards = entries.map((entry) => {
    const key = quotaKey(entry)
    const realWindows = (entry.windows || []).map(normalizeQuotaWindow)
    const hasRealWindows = realWindows.length > 0

    const estimateLeft = entry.estimate?.left
    const estimateSet = entry.estimate?.set
    const balanceText =
      entry.balance ||
      (typeof estimateLeft === "number" && Number.isFinite(estimateLeft)
        ? `$${estimateLeft.toFixed(2)}`
        : undefined)

    let windows = realWindows
    if (!hasRealWindows) {
      if (balanceText) {
        const hasRatio =
          typeof estimateSet === "number" &&
          estimateSet > 0 &&
          typeof estimateLeft === "number" &&
          Number.isFinite(estimateLeft)
        const remPct = hasRatio ? clampedPercent((estimateLeft / estimateSet) * 100) : 100
        windows = [
          {
            name: "balance",
            displayName: "可用余额",
            remainingPercent: remPct,
            usedPercent: clampedPercent(100 - remPct),
            displayValue: balanceText,
            isCredits: true,
            isSynthetic: true,
          },
        ]
      } else {
        windows = [
          {
            name: "subscription",
            displayName: "订阅有效",
            remainingPercent: 100,
            usedPercent: 0,
            resetsAt: entry.until,
            displayValue: entry.plan || "有效",
            isCredits: true,
            isSynthetic: true,
          },
        ]
      }
    }

    const primaryWindow: NormalizedQuotaWindow =
      windows.find((w) => !w.isCredits) || windows[0]

    const rateWindows = realWindows.filter((w) => !w.isCredits)
    const worstRemainingPercent = hasRealWindows
      ? rateWindows.length > 0
        ? Math.min(...rateWindows.map((w) => w.remainingPercent))
        : Math.min(...realWindows.map((w) => w.remainingPercent))
      : 101

    const isExhausted =
      hasRealWindows &&
      rateWindows.length > 0 &&
      rateWindows.every((w) => w.remainingPercent <= 0)

    return {
      key,
      provider: entry.provider || "unknown",
      name: entry.name || entry.provider || "未知供应商",
      plan: entry.plan || "",
      user: entry.user || "",
      hasRealWindows,
      balanceText,
      until: entry.until,
      windows,
      primaryWindow,
      worstRemainingPercent,
      isExhausted,
      resetCardsCount: Number(entry.resets?.count || 0),
      resetCardsUntil: entry.resets?.until,
      readAt: entry.readAt,
      lastServedAt: entry.lastServedAt,
      pinned: pinned.has(key),
    } satisfies NormalizedQuotaCard
  })

  return sortQuotaCards(cards)
}

export function normalizeCooldowns(
  providers: MagpieProviderEntry[] | undefined | null
): NormalizedCooldownItem[] {
  if (!Array.isArray(providers)) return []
  const out: NormalizedCooldownItem[] = []
  for (const provider of providers) {
    const accountRests = provider.accountRests || {}
    for (const [account, rests] of Object.entries(accountRests)) {
      if (!Array.isArray(rests)) continue
      for (const rest of rests) {
        if (!rest || !rest.key) continue
        out.push({
          key: rest.key,
          providerId: provider.id || "",
          providerName: provider.name || provider.id || "供应商",
          subject: account,
          model: rest.model,
          until: rest.until,
          reason: rest.why || rest.reason || "冷却中",
        })
      }
    }
    const keyList = provider.keyList || []
    for (const keyInfo of keyList) {
      if (keyInfo && keyInfo.rest && keyInfo.rest.key) {
        out.push({
          key: keyInfo.rest.key,
          providerId: provider.id || "",
          providerName: provider.name || provider.id || "供应商",
          subject: keyInfo.name || keyInfo.masked || "API 密钥",
          model: keyInfo.rest.model,
          until: keyInfo.rest.until,
          reason: keyInfo.rest.why || keyInfo.rest.reason || "冷却中",
        })
      }
    }
  }
  return out
}

function resolveFieldOptions(
  field: NonNullable<MagpieStateAgent["fields"]>[number],
  globalOptions?: MagpieStateOption[],
  optionLists?: number[][]
): MagpieStateOption[] {
  if (Array.isArray(field.options) && field.options.length > 0) {
    return field.options.filter((o): o is MagpieStateOption => Boolean(o && typeof o.value === "string"))
  }
  if (
    typeof field.list === "number" &&
    field.list >= 1 &&
    Array.isArray(optionLists) &&
    Array.isArray(globalOptions)
  ) {
    const indices = optionLists[field.list - 1]
    if (Array.isArray(indices)) {
      const resolved: MagpieStateOption[] = []
      for (const idx of indices) {
        if (typeof idx === "number" && idx >= 0 && idx < globalOptions.length) {
          const opt = globalOptions[idx]
          if (opt && typeof opt.value === "string") {
            resolved.push({
              ...opt,
              label: opt.label || opt.value,
            })
          }
        }
      }
      return resolved
    }
  }
  return []
}

function findPrimaryModelField(
  fields: MagpieStateAgent["fields"] | MagpieStateAgent["own"],
  globalOptions?: MagpieStateOption[],
  optionLists?: number[][]
): { key: string; label: string; value: string; options: MagpieStateOption[] } | null {
  if (!Array.isArray(fields)) return null
  const preferred = fields.find((f) => /model|模型|tier/i.test(`${f.key} ${f.label}`))
  const candidate =
    preferred ||
    fields.find((f) => resolveFieldOptions(f, globalOptions, optionLists).length > 0) ||
    fields[0]
  if (!candidate) return null
  return {
    key: candidate.key,
    label: candidate.label || candidate.key,
    value: String(candidate.value ?? ""),
    options: resolveFieldOptions(candidate, globalOptions, optionLists),
  }
}

export function normalizeAgentControls(
  agents: MagpieStateAgent[] | undefined | null,
  globalOptions?: MagpieStateOption[],
  optionLists?: number[][]
): NormalizedAgentControl[] {
  if (!Array.isArray(agents)) return []
  return agents
    .map((agent) => {
      const primary =
        findPrimaryModelField(agent.fields, globalOptions, optionLists) ||
        findPrimaryModelField(agent.own, globalOptions, optionLists)
      if (!primary) return null
      const options = primary.options
      const currentOption = options.find((o) => o.value === primary.value)
      const allFields = (agent.fields || [])
        .map((f) => ({
          key: f.key,
          label: f.label || f.key,
          value: String(f.value ?? ""),
          options: resolveFieldOptions(f, globalOptions, optionLists),
        }))
        .filter((f) => f.options.length > 0)
      return {
        id: agent.id,
        name: agent.name || agent.id,
        wired: Boolean(agent.wired),
        native: Boolean(agent.native),
        primaryFieldKey: primary.key,
        primaryFieldLabel: primary.label,
        currentModelValue: primary.value,
        currentModelLabel: currentOption?.label || primary.value || "未指定",
        availableOptions: options,
        allFields,
      } satisfies NormalizedAgentControl
    })
    .filter((x): x is NormalizedAgentControl => x !== null)
}

export function normalizeTraces(
  raw: MagpieTraceResponse | undefined | null
): { items: NormalizedTraceItem[]; seq: number; totals: { requests: number; rerouted: number; errors: number } } {
  const routes: MagpieTraceRoute[] = Array.isArray(raw?.routes) ? raw.routes : []
  const items = routes.map((route) => {
    const tries = Array.isArray(route.tries) ? route.tries : []
    const rerouted = tries.length > 1
    const status = Number(route.status || 0)
    const isError = status >= 400 || tries.some((t) => (t.status || 0) >= 400)
    return {
      id: Number(route.id || route.seq || 0),
      seq: Number(route.seq || 0),
      time: route.time || new Date().toISOString(),
      agent: route.agent || "unknown",
      requestedModel: route.model || "未知请求",
      servedModel: route.served || route.tries?.[route.tries.length - 1]?.served || route.model || "未知模型",
      provider: route.provider || "",
      groupName: route.group?.name,
      done: Boolean(route.done),
      status,
      rerouted,
      isError,
      ms: Number(route.ms || 0),
      tokens: Number(route.tokens || 0),
      outTokens: Number(route.out || 0),
      costUsd: Number(route.cost || 0),
      tries,
      orderCount: Array.isArray(route.order) ? route.order.length : 0,
    } satisfies NormalizedTraceItem
  })
  return {
    items: items.sort((a, b) => b.id - a.id),
    seq: Number(raw?.seq || 0),
    totals: {
      requests: Number(raw?.totals?.requests || 0),
      rerouted: Number(raw?.totals?.rerouted || 0),
      errors: Number(raw?.totals?.errors || 0),
    },
  }
}

export function normalizeContext(raw: MagpieContextResponse | undefined | null) {
  return Array.isArray(raw?.agents) ? raw.agents : []
}

export function normalizeMcp(raw: MagpieMcpUsageResponse | undefined | null) {
  return raw && typeof raw === "object" ? raw : null
}

export function normalizeGroups(raw: MagpieGroupsResponse | undefined | null) {
  return Array.isArray(raw?.groups) ? raw.groups : []
}

export function normalizeProviders(raw: MagpieProviderEntry[] | undefined | null) {
  return Array.isArray(raw) ? raw : []
}

export function quotaHeatLevel(remainingPercent: number): number {
  if (remainingPercent <= 0) return 4
  if (remainingPercent <= 15) return 4
  if (remainingPercent <= 38) return 3
  if (remainingPercent <= 68) return 2
  return 1
}
