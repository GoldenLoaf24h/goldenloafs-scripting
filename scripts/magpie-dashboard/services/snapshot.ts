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

export type DashboardScope = "overview" | "quotas" | "trace" | "control" | "health" | "widget"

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

function records<T>(value: T[]): T[] {
  if (!Array.isArray(value)) throw new Error("数据格式不兼容")
  return value.filter((item) => Boolean(item && typeof item === "object" && !Array.isArray(item)))
}

function requiredNumber(value: number): number {
  if (!Number.isFinite(value)) throw new Error("缺少数值字段")
  return value
}

type CachedPatch = { at: number; patch: Partial<DashboardSnapshot> }

export class DashboardReader {
  private readonly cache = new Map<string, CachedPatch>()
  private readonly iconRegistry: Record<string, string> = Object.create(null)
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
  }

  private mergeIcons(next: Record<string, string>): Record<string, string> {
    for (const [k, v] of Object.entries(next)) {
      if (k && v) this.iconRegistry[k] = v
    }
    return { ...this.iconRegistry }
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
  ) {
    const client = new MagpieRemoteClient(this.config, signal, scope === "widget" ? 7_000 : 12_000)
    const period = scope === "widget" ? "today" : settings.period
    const snapshot = emptySnapshot(period)

    const read = async (
      key: string,
      label: string,
      ttl: number,
      task: () => Promise<Partial<DashboardSnapshot>>,
      required = false
    ) => {
      const previous = this.cache.get(key)
      if (!force && previous && Date.now() - previous.at < ttl) return { value: previous, required }
      try {
        const patch = await task()
        if (signal.aborted) throw new Error("刷新已取消")
        const value = { at: Date.now(), patch }
        this.cache.set(key, value)
        return { value, required }
      } catch (error) {
        if (signal.aborted || (error instanceof MagpieApiError && error.isAuthError)) throw error
        if (required && !previous) throw error
        return {
          value: previous,
          required,
          warning: `${label}${previous ? "未更新，保留上次记录" : "暂不可用"}`,
        }
      }
    }

    const day = localDateKey()
    const state = (required: boolean) =>
      read(
        "state",
        "网关状态",
        10_000,
        async () => {
          const raw = await client.getState()
          if (
            typeof raw.settings?.gatewayPaused !== "boolean" &&
            !Number.isFinite(raw.served) &&
            !Array.isArray(raw.agents)
          ) {
            throw new Error("返回内容不是 Magpie 网关状态")
          }
          this.statePaused = typeof raw.settings?.gatewayPaused === "boolean" ? raw.settings.gatewayPaused : null
          const iconMap = this.mergeIcons(buildIconMap(raw.agents, null, null))
          return {
            fxRate: raw.fx?.rate && Number.isFinite(raw.fx.rate) && raw.fx.rate > 0 ? raw.fx.rate : 6.7,
            ...this.resolveGatewayFlags(),
            iconMap,
            servedModelsCount: typeof raw.served === "number" && Number.isFinite(raw.served) ? raw.served : 0,
            agents: normalizeAgentControls(raw.agents, raw.options, raw.optionLists),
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
          const raw = records(await client.getQuotas())
          const iconMap = this.mergeIcons(buildIconMap(null, null, raw))
          return {
            quotas: normalizeQuotaCards(raw),
            iconMap,
          }
        },
        required
      )

    const providers = (ttl = 45_000) =>
      read("providers", "供应商状态", ttl, async () => {
        const raw = await client.getProviders()
        const list = normalizeProviders(records(raw.providers ?? []))
        const gateway = raw.gateway
        this.providerGateway =
          gateway && typeof gateway === "object"
            ? {
                running: typeof gateway.running === "boolean" ? gateway.running : undefined,
                paused: typeof gateway.paused === "boolean" ? gateway.paused : undefined,
                mine: typeof gateway.mine === "boolean" ? gateway.mine : undefined,
              }
            : null
        const iconMap = this.mergeIcons(buildIconMap(null, list, null))
        return {
          providers: list,
          cooldowns: normalizeCooldowns(list),
          ...this.resolveGatewayFlags(),
          iconMap,
        }
      })

    const overview = () => [
      state(true),
      read("traffic", "实时流量", 6_000, async () => {
        const traffic = await client.getTraffic()
        requiredNumber(traffic.requests)
        return { traffic }
      }),
      read(
        `usage:${period}:${day}`,
        "用量",
        15_000,
        async () => {
          const usage = await client.getUsage(period)
          requiredNumber(usage.calls)
          return {
            usage: {
              ...usage,
              series: records(usage.series ?? []).slice(-120),
              models: records(usage.models ?? []),
            },
          }
        },
        true
      ),
      read(`savings:${period}:${day}`, "省钱统计", 60_000, async () => {
        const saved = await client.getGroupsSaved(period)
        requiredNumber(saved.cost)
        return {
          saved: {
            ...saved,
            days: records(saved.days ?? []).filter((item) => typeof item.day === "string"),
          },
        }
      }),
    ]

    const tasks =
      scope === "overview"
        ? [
            ...overview(),
            providers(45_000),
            quotas(false),
            read(`heatmap:${day}`, "历史热力图", 300_000, async () => ({
              heatmap: records((await client.getHeatmap()).days),
            })),
          ]
        : scope === "widget"
          ? [...overview(), quotas(true), providers(45_000)]
          : scope === "quotas"
            ? [
                quotas(true),
                read(`quotaHistory:${day}`, "额度历史", 300_000, async () => ({
                  quotaHistory: records(await client.getQuotaHistory()),
                })),
              ]
            : scope === "trace"
              ? [
                  state(false),
                  providers(60_000),
                  read(
                    "trace",
                    "路由轨迹",
                    6_000,
                    async () => {
                      const after = force ? 0 : this.traceBuffer.seq
                      const raw = await client.getTrace(after)
                      requiredNumber(raw.seq)
                      const trace = normalizeTraces({ ...raw, routes: records(raw.routes ?? []) }, this.iconRegistry)
                      const items = force
                        ? trace.items
                        : mergeTraces(this.traceBuffer.items, trace.items, this.traceBuffer.seq, trace.seq)
                      this.traceBuffer = { seq: trace.seq, items, totals: trace.totals }
                      return {
                        traces: items,
                        traceSeq: trace.seq,
                        traceTotals: trace.totals,
                        iconMap: { ...this.iconRegistry },
                      }
                    },
                    true
                  ),
                ]
              : scope === "control"
                ? [
                    state(true),
                    providers(20_000),
                    read("groups", "路由组", 120_000, async () => ({
                      groups: normalizeGroups(await client.getGroups()),
                    })),
                  ]
                : [
                    state(false),
                    read(
                      "context",
                      "上下文健康",
                      120_000,
                      async () => ({ contextAgents: normalizeContext(await client.getContext()) }),
                      true
                    ),
                    read(`mcp:${period}:${day}`, "MCP 调用", 120_000, async () => ({
                      mcp: normalizeMcp(await client.getMcpUsage(period)),
                    })),
                  ]

    const complete = Promise.allSettled(tasks)
    const assemble = (results: Awaited<typeof complete>, pending = false) => {
      if (signal.aborted) throw new Error("刷新已取消")
      const failures = results.filter((item): item is PromiseRejectedResult => item.status === "rejected")
      if (failures.length) {
        const auth = failures.find(({ reason }) => reason instanceof MagpieApiError && reason.isAuthError)
        if (auth) this.invalidate()
        throw (auth ?? failures[0]).reason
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
      next.iconMap = { ...this.iconRegistry }
      next.detailsPending = pending
      next.fetchedAt = new Date(oldest).toISOString()
      return next
    }

    if (onPrimary && (scope === "overview" || scope === "quotas")) {
      const primary = await Promise.allSettled(tasks.slice(0, scope === "overview" ? 3 : 1))
      if (!signal.aborted && primary.every((result) => result.status === "fulfilled" && !result.value.warning)) {
        onPrimary(assemble(primary, true))
      }
    }

    const next = assemble(await complete)
    if (scope === "widget" && next.quotas.length) {
      const pins = new Set(settings.pinnedQuotaKeys)
      next.quotas = sortQuotaCards(next.quotas.map((item) => ({ ...item, pinned: pins.has(item.key) })))
    }
    if (this.cache.size > 24) {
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
