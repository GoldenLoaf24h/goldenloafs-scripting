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
      ? `${Math.round(raw.limit * remainingPercent / 100)} / ${raw.limit}`
      : undefined)
  return {
    name: typeof raw.name === "string" ? raw.name : "额度",
    displayName: friendlyWindowName(typeof raw.name === "string" ? raw.name : ""),
    remainingPercent,
    usedPercent: clampedPercent(usedRaw),
    overLimit: usedRaw > 100,
    resetSecs: Number.isFinite(raw.resetSecs) ? raw.resetSecs : undefined,
    resetsAt: typeof raw.resetsAt === "string" ? raw.resetsAt : undefined,
    displayValue: typeof displayValue === "string" ? displayValue : undefined,
    unit: raw?.unit,
    isCredits: Boolean(raw?.credits || raw?.unit === "credits" || raw?.name === "Credits"),
  }
}

function quotaBaseKey(entry: MagpieQuotaEntry): string {
  const provider = (entry.provider || "unknown").trim()
  const user = typeof entry.user === "string" ? entry.user.trim() : ""
  if (user) return `${provider}:${user}`
  const plan = typeof entry.plan === "string" ? entry.plan.trim() : ""
  const name = typeof entry.name === "string" ? entry.name.trim() : "default"
  return `${provider}:${name}${plan ? `#${plan}` : ""}`
}

export function sortQuotaCards(cards: NormalizedQuotaCard[]): NormalizedQuotaCard[] {
  return [...cards].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    if (a.hasRealWindows !== b.hasRealWindows) return a.hasRealWindows ? -1 : 1
    if (a.hasRealWindows && b.hasRealWindows) {
      if (a.isExhausted !== b.isExhausted) return a.isExhausted ? -1 : 1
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
  const byUserKey = new Map<string, MagpieQuotaEntry>()
  const anonymousOccurrences = new Map<string, number>()
  const deduped: Array<{ key: string; entry: MagpieQuotaEntry }> = []

  for (const entry of entries) {
    if (!entry || typeof entry.provider !== "string" || !entry.provider.trim()) continue
    const hasUser = typeof entry.user === "string" && entry.user.trim().length > 0
    const base = quotaBaseKey(entry)
    if (hasUser) {
      const prior = byUserKey.get(base)
      if (!prior || (Date.parse(entry.readAt || "") || 0) >= (Date.parse(prior.readAt || "") || 0)) {
        byUserKey.set(base, entry)
      }
    } else {
      const count = (anonymousOccurrences.get(base) ?? 0) + 1
      anonymousOccurrences.set(base, count)
      deduped.push({ key: count === 1 ? base : `${base}#${count}`, entry })
    }
  }
  for (const [key, entry] of byUserKey) {
    deduped.push({ key, entry })
  }

  const cards = deduped.map(({ key, entry }) => {
    const realWindows = (Array.isArray(entry.windows) ? entry.windows : [])
      .filter((window) => window && Number.isFinite(window.used)).map(normalizeQuotaWindow)
    const hasRealWindows = realWindows.length > 0

    const estimateLeft = entry.estimate?.left
    const estimateSet = entry.estimate?.set
    const balanceText =
      (typeof entry.balance === "string" && entry.balance.trim()) ||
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
            displayName: "订阅信息",
            remainingPercent: 100,
            usedPercent: 0,
            resetsAt: entry.until,
            displayValue: typeof entry.plan === "string" && entry.plan ? entry.plan : "暂无额度数据",
            isCredits: true,
            isSynthetic: true,
          },
        ]
      }
    }

    const rateWindows = realWindows.filter((w) => !w.isCredits)
    const primaryWindow = (rateWindows.length ? rateWindows : windows).reduce((lowest, item) =>
      item.remainingPercent < lowest.remainingPercent ? item : lowest
    )
    const worstRemainingPercent = hasRealWindows ? primaryWindow.remainingPercent : 101
    const effectiveWindows = rateWindows.length ? rateWindows : realWindows
    const isExhausted = hasRealWindows && effectiveWindows.some((window) => window.remainingPercent <= 0)

    return {
      key,
      provider: entry.provider.trim(),
      name: typeof entry.name === "string" && entry.name ? entry.name : entry.provider,
      icon: typeof entry.icon === "string" && entry.icon.trim() ? entry.icon.trim() : undefined,
      plan: typeof entry.plan === "string" ? entry.plan : "",
      user: typeof entry.user === "string" ? entry.user.trim() : "",
      hasRealWindows,
      isBalanceOnly: !hasRealWindows && Boolean(balanceText),
      isSubscriptionOnly: !hasRealWindows && !balanceText,
      balanceText,
      estimate: entry.estimate,
      until: typeof entry.until === "string" ? entry.until : undefined,
      windows,
      primaryWindow,
      worstRemainingPercent,
      isExhausted,
      resetCardsCount: Number.isFinite(entry.resets?.count) ? Math.max(0, Number(entry.resets?.count)) : 0,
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
    if (!provider) continue
    const accountRests = provider.accountRests || {}
    for (const [account, rests] of Object.entries(accountRests)) {
      if (!Array.isArray(rests)) continue
      for (const rest of rests) {
        if (!rest || !rest.key) continue
        out.push({
          key: rest.key,
          providerId: provider.id || "",
          providerName: provider.name || provider.id || "供应商",
          providerIcon: provider.icon || provider.account?.agentIcon,
          subject: account,
          model: rest.model,
          until: rest.until,
          reason: rest.why || rest.reason || "冷却中",
        })
      }
    }
    const keyList = Array.isArray(provider.keyList) ? provider.keyList : []
    for (const keyInfo of keyList) {
      if (keyInfo && keyInfo.rest && keyInfo.rest.key) {
        out.push({
          key: keyInfo.rest.key,
          providerId: provider.id || "",
          providerName: provider.name || provider.id || "供应商",
          providerIcon: provider.icon || provider.account?.agentIcon,
          subject: keyInfo.name || keyInfo.masked || "API 密钥",
          model: keyInfo.rest.model,
          until: keyInfo.rest.until,
          reason: keyInfo.rest.why || keyInfo.rest.reason || "冷却中",
        })
      }
    }
  }
  return [...new Map(out.map((item) => [item.key, item])).values()]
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
  const valid = fields.filter((field) => field && typeof field.key === "string")
  const candidate = valid.find((field) => /(?:^|[\s_-])(?:model|models|tier)(?:$|[\s_-])|模型/i.test(`${field.key} ${field.label}`))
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
    .map((agent): NormalizedAgentControl | null => {
      if (!agent || typeof agent.id !== "string") return null
      const primary =
        findPrimaryModelField(agent.fields, globalOptions, optionLists) ||
        findPrimaryModelField(agent.own, globalOptions, optionLists)
      if (!primary) return null
      const seenOpt = new Set<string>()
      const options = primary.options.filter((opt) => {
        if (!opt || typeof opt.value !== "string" || seenOpt.has(opt.value)) return false
        seenOpt.add(opt.value)
        return true
      })
      const currentOption = options.find((o) => o.value === primary.value)
      const allFields = (Array.isArray(agent.fields) ? agent.fields : [])
        .filter((field) => field && typeof field.key === "string")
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
        icon: typeof agent.icon === "string" && agent.icon.trim() ? agent.icon.trim() : undefined,
        wired: Boolean(agent.wired),
        native: Boolean(agent.native),
        primaryFieldKey: primary.key,
        primaryFieldLabel: primary.label,
        currentModelValue: primary.value,
        currentModelLabel: currentOption?.label || primary.value || "未指定",
        availableOptions: options,
        allFields,
      }
    })
    .filter((x): x is NormalizedAgentControl => x !== null)
}

export function normalizeTraces(
  raw: MagpieTraceResponse | undefined | null,
  iconMap: Record<string, string> = {}
): { items: NormalizedTraceItem[]; seq: number; totals: { requests: number; rerouted: number; errors: number } } {
  const routes: MagpieTraceRoute[] = Array.isArray(raw?.routes) ? raw.routes.filter((route) => route && Number.isFinite(route.id || route.seq)) : []
  const items = routes.map((route) => {
    const tries = Array.isArray(route.tries) ? route.tries.filter((attempt) => attempt && typeof attempt === "object") : []
    const rerouted = tries.length > 1
    const finalTry = tries[tries.length - 1]
    const status = Number(route.status || finalTry?.status || 0)
    const isError = Boolean(route.done && (status >= 400 || route.error || (status === 0 && finalTry?.error)))
    const agentKey = route.agent || "unknown"
    const providerKey = route.provider || ""
    return {
      id: Number(route.id || route.seq || 0),
      seq: Number(route.seq || 0),
      time: typeof route.time === "string" ? route.time : "",
      agent: agentKey,
      agentIcon: iconMap[agentKey],
      session: typeof route.session === "string" ? route.session : undefined,
      kind: typeof route.kind === "string" ? route.kind : undefined,
      requestedModel: route.model || "未知请求",
      servedModel: route.served || finalTry?.served || route.model || "未知模型",
      provider: providerKey,
      providerIcon: providerKey ? iconMap[providerKey] : undefined,
      effort: typeof route.effort === "string" && route.effort.trim() ? route.effort.trim() : undefined,
      groupId: typeof route.group?.id === "string" ? route.group.id : undefined,
      groupName: route.group?.name,
      groupRouting: typeof route.group?.routing === "string" ? route.group.routing : undefined,
      done: Boolean(route.done),
      status,
      error: typeof route.error === "string" && route.error.trim() ? route.error.trim() : (typeof finalTry?.error === "string" ? finalTry.error.trim() : undefined),
      rerouted,
      isError,
      ms: Number(route.ms || 0),
      tokens: Number(route.tokens || 0),
      outTokens: Number(route.out || 0),
      costUsd: Number(route.cost || 0),
      tries,
      order: Array.isArray(route.order)
        ? route.order.filter((o): o is NonNullable<MagpieTraceRoute["order"]>[number] => Boolean(o && typeof o === "object"))
        : [],
      orderCount: Array.isArray(route.order) ? route.order.length : 0,
    } satisfies NormalizedTraceItem
  })
  return {
    items: [...new Map(items.sort((a, b) => a.seq - b.seq).map((item) => [item.id, item])).values()].sort((a, b) => b.id - a.id).slice(0, 60),
    seq: Number(raw?.seq || 0),
    totals: {
      requests: Number(raw?.totals?.requests || 0),
      rerouted: Number(raw?.totals?.rerouted || 0),
      errors: Number(raw?.totals?.errors || 0),
    },
  }
}

export function mergeTraces(
  existing: NormalizedTraceItem[],
  incoming: NormalizedTraceItem[],
  prevSeq: number,
  nextSeq: number
): NormalizedTraceItem[] {
  if (nextSeq < prevSeq || prevSeq <= 0) {
    return incoming.slice(0, 60)
  }
  if (incoming.length === 0) return existing
  const merged = new Map<number, NormalizedTraceItem>()
  for (const item of existing) merged.set(item.id, item)
  for (const item of incoming) {
    const prev = merged.get(item.id)
    if (!prev || item.seq >= prev.seq) merged.set(item.id, item)
  }
  return [...merged.values()].sort((a, b) => b.id - a.id).slice(0, 60)
}

export function buildIconMap(
  agents?: MagpieStateAgent[] | null,
  providers?: MagpieProviderEntry[] | null,
  quotas?: MagpieQuotaEntry[] | null
): Record<string, string> {
  const map: Record<string, string> = Object.create(null)
  if (Array.isArray(agents)) {
    for (const a of agents) {
      if (a?.id && a.icon) map[a.id] = a.icon
    }
  }
  if (Array.isArray(providers)) {
    for (const p of providers) {
      const ic = p?.icon || p?.account?.agentIcon
      if (p?.id && ic) map[p.id] = ic
    }
  }
  if (Array.isArray(quotas)) {
    for (const q of quotas) {
      if (q?.provider && q.icon && !map[q.provider]) map[q.provider] = q.icon
    }
  }
  return map
}

export function normalizeContext(raw: MagpieContextResponse | undefined | null) {
  return Array.isArray(raw?.agents) ? raw.agents.filter((agent) => agent && typeof agent.agent === "string") : []
}

export function normalizeMcp(raw: MagpieMcpUsageResponse | undefined | null) {
  if (!raw || !Number.isFinite(raw.calls) || !Number.isFinite(raw.failed)) return null
  return { ...raw, servers: Array.isArray(raw.servers) ? raw.servers.filter((server) =>
    server && typeof server.name === "string" && Number.isFinite(server.calls) && Number.isFinite(server.failed)) : [] }
}

export function normalizeGroups(raw: MagpieGroupsResponse | undefined | null) {
  return Array.isArray(raw?.groups) ? raw.groups.filter((group) => group && typeof group.id === "string").map((group) => ({
    ...group,
    memberInfo: Array.isArray(group.memberInfo) ? group.memberInfo.filter((member) => Boolean(member && typeof member === "object")) : undefined,
  })) : []
}

export function normalizeProviders(raw: MagpieProviderEntry[] | undefined | null) {
  return Array.isArray(raw) ? [...new Map(raw.filter((provider) => provider && typeof provider.id === "string" && provider.id)
    .map((provider) => [provider.id, provider])).values()] : []
}

export function quotaHeatLevel(remainingPercent: number): number {
  if (remainingPercent <= 0) return 4
  if (remainingPercent <= 15) return 4
  if (remainingPercent <= 38) return 3
  if (remainingPercent <= 68) return 2
  return 1
}
