import type {
  DashboardSnapshot,
  MagpieConnectionConfig,
  MagpieSettings,
  WidgetSnapshotPayload,
} from "../models/types"
import { computeCacheHitRatio, localDateKey } from "../utils/format"
import { MagpieApiError, MagpieRemoteClient } from "./magpie_client"
import {
  buildIconMap,
  mergeTraces,
  normalizeAgentControls,
  normalizeContext,
  normalizeCooldowns,
  normalizeGroups,
  normalizeMcp,
  normalizeProviders,
  normalizeQuotaCards,
  normalizeTraces,
  sortQuotaCards,
} from "./normalizers"

export type DashboardScope = "overview" | "quotas" | "trace" | "control" | "health" | "widget" | "heatmap"

function emptySnapshot(period: MagpieSettings["period"]): DashboardSnapshot {
  return {
    fetchedAt: "",
    period,
    isDemo: false,
    fxRate: 6.7,
    gatewayPaused: false,
    gatewayRunning: false,
    gatewayMine: false,
    servedModelsCount: 0,
    iconMap: {},
    traffic: { up: 0, down: 0, requests: 0 },
    usage: {
      period,
      calls: 0,
      errors: 0,
      retried: 0,
      canceled: 0,
      input: 0,
      output: 0,
      cache_read: 0,
      cache_write: 0,
      reasoning: 0,
      cost: 0,
      credits: 0,
      timed: 0,
      ttft_ms: 0,
      decode_ms: 0,
      decode_out: 0,
      series: [],
    },
    saved: {
      period,
      cost: 0,
      alone: 0,
      calls: 0,
      groups: [],
      days: [],
    },
    heatmap: [],
    quotas: [],
    quotaHistory: [],
    cooldowns: [],
    agents: [],
    groups: [],
    providers: [],
    traces: [],
    traceSeq: 0,
    traceTotals: { requests: 0, rerouted: 0, errors: 0 },
    contextAgents: [],
    mcp: null,
    partialErrors: [],
  }
}

function safeRecords<T>(value: unknown): T[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is T => Boolean(item && typeof item === "object" && !Array.isArray(item)))
}

function safeNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback
}

type CachedPatch = { at: number; patch: Partial<DashboardSnapshot>; sig?: string }

function traceSignature(items: DashboardSnapshot["traces"], seq: number): string {
  let inFlight = 0
  let msSum = 0
  for (let i = 0; i < Math.min(items.length, 12); i++) {
    const t = items[i]
    if (!t.done) inFlight++
    msSum += t.ms || 0
  }
  const head = items[0]
  return `${seq}:${items.length}:${inFlight}:${head?.id ?? 0}:${head?.done ? 1 : 0}:${head?.tries?.length ?? 0}:${msSum}`
}

export class DashboardReader {
  private readonly cache = new Map<string, CachedPatch>()
  private readonly inflight = new Map<string, Promise<CachedPatch>>()
  private readonly lastScopeSnapshot = new Map<string, { sig: string; snapshot: DashboardSnapshot; minExpiry: number }>()
  private readonly iconRegistry: Record<string, string> = Object.create(null)
  private iconSnapshot: Record<string, string> = {}
  private traceBuffer: {
    seq: number
    items: DashboardSnapshot["traces"]
    totals: DashboardSnapshot["traceTotals"]
  } = { seq: 0, items: [], totals: { requests: 0, rerouted: 0, errors: 0 } }
  private statePaused: boolean | null = null
  private providerGateway: { paused?: boolean; running?: boolean; mine?: boolean } | null = null

  constructor(private readonly config: MagpieConnectionConfig) {}

  invalidate(keys?: string[]): void {
    if (!keys) {
      this.cache.clear()
      this.inflight.clear()
      this.lastScopeSnapshot.clear()
      this.traceBuffer = { seq: 0, items: [], totals: { requests: 0, rerouted: 0, errors: 0 } }
      this.statePaused = null
      this.providerGateway = null
      return
    }
    for (const key of keys) {
      for (const cachedKey of [...this.cache.keys()]) {
        if (cachedKey === key || cachedKey.startsWith(`${key}:`)) {
          this.cache.delete(cachedKey)
        }
      }
    }
    this.lastScopeSnapshot.clear()
  }

  /**
   * Instant O(1) synchronous SWR peek from shared sub-caches.
   * Allows zero-spinner tab switches and Hero-Zoom portals while delta refresh runs in background.
   */
  peek(scope: DashboardScope, settings: MagpieSettings): DashboardSnapshot | undefined {
    const period = scope === "widget" ? "today" : settings.period
    const scopeKey = scope === "overview" || scope === "health" ? `${scope}:${period}` : scope
    const cachedScope = this.lastScopeSnapshot.get(scopeKey)
    if (cachedScope) return cachedScope.snapshot

    const day = localDateKey()
    const keys =
      scope === "overview"
        ? ["state", "traffic", `usage:${period}:${day}`, `savings:${period}:${day}`, "providers", "quotas", `heatmap:${day}`]
        : scope === "quotas"
          ? ["quotas", `quotaHistory:${day}`]
          : scope === "trace"
            ? ["state", "providers", "quotas", "groups", "trace"]
            : scope === "control"
              ? ["state", "providers", "groups"]
              : scope === "health"
                ? ["state", "context", `mcp:${period}:${day}`]
                : ["state", "traffic", `usage:today:${day}`, `savings:today:${day}`, "quotas", "providers"]

    let hasPrimary = false
    const requiredKey =
      scope === "overview"
        ? `usage:${period}:${day}`
        : scope === "quotas"
          ? "quotas"
          : scope === "trace"
            ? "trace"
            : scope === "control"
              ? "state"
              : scope === "health"
                ? "context"
                : "state"

    const next = emptySnapshot(period)
    let oldest = Date.now()
    for (const k of keys) {
      const entry = this.cache.get(k)
      if (!entry) continue
      if (k === requiredKey) hasPrimary = true
      Object.assign(next, entry.patch)
      oldest = Math.min(oldest, entry.at)
    }
    if (!hasPrimary) return undefined
    Object.assign(next, this.resolveGatewayFlags())
    next.iconMap = this.iconSnapshot
    next.fetchedAt = new Date(oldest).toISOString()
    return next
  }

  private mergeIcons(next: Record<string, string>): Record<string, string> {
    let dirty = false
    for (const [k, v] of Object.entries(next)) {
      if (k && v && this.iconRegistry[k] !== v) {
        this.iconRegistry[k] = v
        dirty = true
      }
    }
    if (dirty) {
      this.iconSnapshot = { ...this.iconRegistry }
    }
    return this.iconSnapshot
  }

  private resolveGatewayFlags(): Pick<DashboardSnapshot, "gatewayPaused" | "gatewayRunning" | "gatewayMine"> {
    const paused = this.providerGateway?.paused ?? this.statePaused ?? false
    const running = this.providerGateway?.running === true
    const mine = this.providerGateway?.mine === true && typeof this.providerGateway.paused === "boolean"
    return { gatewayPaused: paused, gatewayRunning: running, gatewayMine: mine }
  }

  async read(
    scope: DashboardScope,
    settings: MagpieSettings,
    signal: AbortSignal,
    force = false,
    onPrimary?: (snapshot: DashboardSnapshot) => void
  ): Promise<DashboardSnapshot> {
    const period = scope === "widget" ? "today" : settings.period
    const scopeKey = scope === "overview" || scope === "health" ? `${scope}:${period}` : scope
    const now = Date.now()

    // O(1) zero-allocation fast-path when every slice in this scope is still fresh
    if (!force && scope !== "widget") {
      const cachedScope = this.lastScopeSnapshot.get(scopeKey)
      if (cachedScope && now < cachedScope.minExpiry) {
        return cachedScope.snapshot
      }
    }

    const client = new MagpieRemoteClient(this.config, signal, scope === "widget" ? 7_000 : 12_000)
    const snapshot = emptySnapshot(period)
    let minExpiry = Number.POSITIVE_INFINITY

    const read = async (
      key: string,
      label: string,
      ttl: number,
      task: () => Promise<{ patch: Partial<DashboardSnapshot>; sig?: string }>,
      required = false
    ) => {
      const previous = this.cache.get(key)
      if (!force && previous && Date.now() - previous.at < ttl) {
        minExpiry = Math.min(minExpiry, previous.at + ttl)
        return { key, value: previous, required }
      }
      if (!force) {
        const running = this.inflight.get(key)
        if (running) {
          try {
            const value = await running
            minExpiry = Math.min(minExpiry, value.at + ttl)
            return { key, value, required }
          } catch (error) {
            if (signal.aborted || (error instanceof MagpieApiError && error.isAuthError)) throw error
            if (required && !previous) throw error
            return {
              key,
              value: previous,
              required,
              warning: `${label}${previous ? "未更新，保留上次记录" : "暂不可用"}`,
            }
          }
        }
      }

      const work = (async () => {
        const res = await task()
        const value: CachedPatch = { at: Date.now(), patch: res.patch, sig: res.sig }
        this.cache.set(key, value)
        return value
      })()

      if (!force) this.inflight.set(key, work)
      try {
        const value = await work
        if (signal.aborted) throw new Error("刷新已取消")
        minExpiry = Math.min(minExpiry, value.at + ttl)
        return { key, value, required }
      } catch (error) {
        if (signal.aborted || (error instanceof MagpieApiError && error.isAuthError)) throw error
        if (required && !previous) throw error
        return {
          key,
          value: previous,
          required,
          warning: `${label}${previous ? "未更新，保留上次记录" : "暂不可用"}`,
        }
      } finally {
        if (this.inflight.get(key) === work) this.inflight.delete(key)
      }
    }

    const day = localDateKey()
    const state = (required: boolean, ttl = 18_000) =>
      read(
        "state",
        "网关状态",
        ttl,
        async () => {
          const raw = await client.getState()
          this.statePaused = typeof raw?.settings?.gatewayPaused === "boolean" ? raw.settings.gatewayPaused : null
          const iconMap = this.mergeIcons(buildIconMap(raw?.agents, null, null))
          const agents = normalizeAgentControls(raw?.agents, raw?.options, raw?.optionLists)
          const servedModelsCount = safeNumber(raw?.served, 0)
          const fxRate = raw?.fx?.rate && Number.isFinite(raw.fx.rate) && raw.fx.rate > 0 ? raw.fx.rate : 6.7
          return {
            patch: {
              fxRate,
              ...this.resolveGatewayFlags(),
              iconMap,
              servedModelsCount,
              agents,
            },
            sig: `st:${this.statePaused}:${servedModelsCount}:${agents.length}:${fxRate}`,
          }
        },
        required
      )

    const quotas = (required = true) =>
      read(
        "quotas",
        "订阅额度",
        120_000,
        async () => {
          const raw = safeRecords(await client.getQuotas())
          const iconMap = this.mergeIcons(buildIconMap(null, null, raw as any))
          const normalized = normalizeQuotaCards(raw as any)
          return {
            patch: { quotas: normalized, iconMap },
            sig: `qt:${normalized.length}:${normalized.reduce((s, q) => s + Math.round(q.worstRemainingPercent), 0)}`,
          }
        },
        required
      )

    const providers = (ttl = 90_000) =>
      read("providers", "供应商状态", ttl, async () => {
        const raw = await client.getProviders()
        const list = normalizeProviders(safeRecords(raw?.providers))
        const gateway = raw?.gateway
        this.providerGateway =
          gateway && typeof gateway === "object"
            ? {
                running: typeof gateway.running === "boolean" ? gateway.running : undefined,
                paused: typeof gateway.paused === "boolean" ? gateway.paused : undefined,
                mine: typeof gateway.mine === "boolean" ? gateway.mine : undefined,
              }
            : null
        const iconMap = this.mergeIcons(buildIconMap(null, list, null))
        const cooldowns = normalizeCooldowns(list)
        return {
          patch: {
            providers: list,
            cooldowns,
            ...this.resolveGatewayFlags(),
            iconMap,
          },
          sig: `pr:${list.length}:${cooldowns.length}:${this.providerGateway?.paused}:${this.providerGateway?.running}`,
        }
      })

    const overview = () => [
      state(true, 18_000),
      read("traffic", "实时流量", 8_000, async () => {
        const traffic = await client.getTraffic()
        const t = {
          up: safeNumber(traffic?.up, 0),
          down: safeNumber(traffic?.down, 0),
          requests: safeNumber(traffic?.requests, 0),
        }
        return { patch: { traffic: t }, sig: `tf:${t.requests}:${t.up}:${t.down}` }
      }),
      read(
        `usage:${period}:${day}`,
        "用量",
        25_000,
        async () => {
          const usage = await client.getUsage(period)
          const u = {
            ...usage,
            period: usage?.period || period,
            calls: safeNumber(usage?.calls, 0),
            errors: safeNumber(usage?.errors, 0),
            input: safeNumber(usage?.input, 0),
            output: safeNumber(usage?.output, 0),
            cache_read: safeNumber(usage?.cache_read, 0),
            cost: safeNumber(usage?.cost, 0),
            series: safeRecords(usage?.series).slice(-120) as any,
            models: safeRecords(usage?.models) as any,
          }
          return {
            patch: { usage: u },
            sig: `us:${u.calls}:${u.errors}:${u.cost.toFixed(4)}:${u.cache_read}`,
          }
        },
        true
      ),
      read(`savings:${period}:${day}`, "省钱统计", 90_000, async () => {
        const saved = await client.getGroupsSaved(period)
        const s = {
          ...saved,
          period: saved?.period || period,
          cost: safeNumber(saved?.cost, 0),
          alone: safeNumber(saved?.alone, 0),
          calls: safeNumber(saved?.calls, 0),
          days: safeRecords(saved?.days).filter((item: any) => typeof item.day === "string") as any,
        }
        return { patch: { saved: s }, sig: `sv:${s.calls}:${s.cost.toFixed(4)}:${s.alone.toFixed(4)}` }
      }),
    ]

    const tasks =
      scope === "overview"
        ? [
            ...overview(),
            providers(90_000),
            quotas(false),
          ]
        : scope === "widget"
          ? [...overview(), quotas(true), providers(60_000)]
          : scope === "quotas"
            ? [
                quotas(true),
                read(`quotaHistory:${day}`, "额度历史", 300_000, async () => {
                  const history = safeRecords(await client.getQuotaHistory()) as any
                  return { patch: { quotaHistory: history }, sig: `qh:${history.length}` }
                }),
              ]
            : scope === "trace"
              ? [
                  state(false, 90_000),
                  providers(90_000),
                  quotas(false),
                  read("groups", "路由组", 180_000, async () => {
                    const groups = normalizeGroups(await client.getGroups())
                    return { patch: { groups }, sig: `gr:${groups.length}` }
                  }),
                  read(
                    "trace",
                    "路由轨迹",
                    1_200,
                    async () => {
                      const after = force ? 0 : this.traceBuffer.seq
                      const raw = await client.getTrace(after)
                      const trace = normalizeTraces(
                        { ...raw, seq: safeNumber(raw?.seq, 0), routes: safeRecords(raw?.routes) as any },
                        this.iconRegistry
                      )
                      const items = force
                        ? trace.items
                        : mergeTraces(this.traceBuffer.items, trace.items, this.traceBuffer.seq, trace.seq)
                      this.traceBuffer = { seq: trace.seq, items, totals: trace.totals }
                      return {
                        patch: {
                          traces: items,
                          traceSeq: trace.seq,
                          traceTotals: trace.totals,
                          iconMap: this.iconSnapshot,
                        },
                        sig: traceSignature(items, trace.seq),
                      }
                    },
                    true
                  ),
                ]
              : scope === "control"
                ? [
                    state(true, 18_000),
                    providers(25_000),
                    read("groups", "路由组", 120_000, async () => {
                      const groups = normalizeGroups(await client.getGroups())
                      return { patch: { groups }, sig: `gr:${groups.length}` }
                    }),
                  ]
                : [
                    state(false, 60_000),
                    read(
                      "context",
                      "上下文健康",
                      120_000,
                      async () => {
                        const contextAgents = normalizeContext(await client.getContext())
                        return { patch: { contextAgents }, sig: `cx:${contextAgents.length}` }
                      },
                      true
                    ),
                    read(`mcp:${period}:${day}`, "MCP 调用", 120_000, async () => {
                      const mcp = normalizeMcp(await client.getMcpUsage(period))
                      return { patch: { mcp }, sig: `mc:${mcp?.calls ?? 0}:${mcp?.failed ?? 0}` }
                    }),
                  ]
    const finalTasks =
      scope === "heatmap"
        ? [
            read(`heatmap:${day}`, "历史热力图", 600_000, async () => {
              const days = safeRecords((await client.getHeatmap())?.days) as any
              return { patch: { heatmap: days }, sig: `hm:${days.length}` }
            }),
          ]
        : tasks

    const complete = Promise.allSettled(finalTasks)
    const assemble = (results: Awaited<typeof complete>, pending = false): DashboardSnapshot => {
      if (signal.aborted) throw new Error("刷新已取消")
      const failures = results.filter((item): item is PromiseRejectedResult => item.status === "rejected")
      if (failures.length) {
        const auth = failures.find(({ reason }) => reason instanceof MagpieApiError && reason.isAuthError)
        if (auth) this.invalidate()
        throw (auth ?? failures[0]).reason
      }

      const sigParts: string[] = [pending ? "P" : "F"]
      for (const result of results) {
        if (result.status !== "fulfilled") continue
        const { key, value, warning } = result.value
        sigParts.push(`${key}=${value?.sig ?? value?.at ?? "none"}${warning ? `!${warning}` : ""}`)
      }
      const combinedSig = sigParts.join("|")
      const resolvedExpiry = Number.isFinite(minExpiry) ? minExpiry : Date.now() + 5_000
      if (!force && !pending) {
        const prev = this.lastScopeSnapshot.get(scopeKey)
        if (prev && prev.sig === combinedSig) {
          prev.minExpiry = resolvedExpiry
          return prev.snapshot
        }
      }

      const next = { ...snapshot, partialErrors: [] as string[] }
      let oldest = Date.now()
      for (const result of results) {
        if (result.status !== "fulfilled") continue
        const { value, required, warning } = result.value
        if (value) {
          Object.assign(next, value.patch)
          if (required) oldest = Math.min(oldest, value.at)
        }
        if (warning) next.partialErrors.push(warning)
      }
      Object.assign(next, this.resolveGatewayFlags())
      if (next.partialErrors.some((warning) => warning.startsWith("供应商状态"))) next.gatewayMine = false
      if (scope === "overview" && next.heatmap.length === 0) {
        const hm = this.cache.get(`heatmap:${day}`)
        if (hm?.patch.heatmap) next.heatmap = hm.patch.heatmap
      }
      next.iconMap = this.iconSnapshot
      next.detailsPending = pending
      next.fetchedAt = new Date(oldest).toISOString()

      if (!pending) {
        this.lastScopeSnapshot.set(scopeKey, { sig: combinedSig, snapshot: next, minExpiry: resolvedExpiry })
      }
      return next
    }

    if (onPrimary && (scope === "overview" || scope === "quotas")) {
      const primary = await Promise.allSettled(finalTasks.slice(0, scope === "overview" ? 3 : 1))
      if (!signal.aborted && primary.every((result) => result.status === "fulfilled" && !result.value.warning)) {
        onPrimary(assemble(primary, true))
      }
    }

    const next = assemble(await complete)
    if (scope === "widget" && next.quotas.length) {
      const pins = new Set(settings.pinnedQuotaKeys)
      next.quotas = sortQuotaCards(next.quotas.map((item) => ({ ...item, pinned: pins.has(item.key) })))
    }
    if (this.cache.size > 28) {
      for (const [key, entry] of this.cache) {
        if (Date.now() - entry.at > 86_400_000) this.cache.delete(key)
      }
    }
    return next
  }
}

export async function refreshQuotasBatch(
  client: MagpieRemoteClient,
  targets: Array<{ provider: string; user?: string }>,
  concurrency = 3,
  signal?: AbortSignal
): Promise<{ succeeded: number; failed: number }> {
  const dedup = new Map<string, { provider: string; user?: string }>()
  for (const t of targets) {
    if (!t.provider) continue
    dedup.set(JSON.stringify([t.provider, t.user || ""]), t)
  }
  const queue = [...dedup.values()]
  if (queue.length === 0) return { succeeded: 0, failed: 0 }
  let cursor = 0
  let succeeded = 0
  let failed = 0
  let authError: MagpieApiError | undefined
  const workerCount = Math.min(Number.isFinite(concurrency) ? Math.max(1, Math.floor(concurrency)) : 3, queue.length)
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < queue.length && !signal?.aborted && !authError) {
      const item = queue[cursor++]
      try {
        await client.refreshQuota(item.provider, item.user || undefined)
        succeeded++
      } catch (error) {
        if (error instanceof MagpieApiError && error.isAuthError) authError = error
        failed++
      }
    }
  })
  await Promise.all(workers)
  if (authError) throw authError
  return { succeeded, failed }
}

export function buildWidgetPayload(snapshot: DashboardSnapshot, settings: MagpieSettings): WidgetSnapshotPayload {
  if (snapshot.period !== "today") throw new Error("小组件只接受今日用量口径")
  const usage = snapshot.usage
  return {
    fetchedAt: snapshot.fetchedAt,
    isDemo: snapshot.isDemo,
    currency: settings.currency,
    fxRate: snapshot.fxRate,
    transparentStyle: settings.widgetTransparentStyle,
    privacyMask: settings.privacyMask,
    gatewayPaused: snapshot.gatewayPaused,
    activeRequests: Number(snapshot.traffic.requests || 0),
    todayCalls: Number(usage.calls || 0),
    todayErrors: Number(usage.errors || 0),
    todayCostUsd: Number(usage.cost || 0),
    todaySavedUsd: Math.max(0, Number(snapshot.saved.alone || 0) - Number(snapshot.saved.cost || 0)),
    todayCacheRatio: computeCacheHitRatio(usage.input, usage.cache_read),
    todayTotalTokens:
      Number(usage.input || 0) +
      Number(usage.output || 0) +
      Number(usage.cache_read || 0) +
      Number(usage.cache_write || 0) +
      Number(usage.reasoning || 0),
    todayCacheReadTokens: Number(usage.cache_read || 0),
    todayInputTokens: Number(usage.input || 0),
    todayOutputTokens: Number(usage.output || 0),
    todayAvgTtftMs: usage.timed && usage.timed > 0 && usage.ttft_ms ? usage.ttft_ms / usage.timed : 0,
    todaySeries: (usage.series || []).slice(-24).map((bucket) => ({
      label: bucket.label,
      calls: Number(bucket.calls || 0),
      cost: Number(bucket.cost || 0),
    })),
    cooldownCount: snapshot.cooldowns.length,
    quotas: snapshot.quotas,
  }
}
