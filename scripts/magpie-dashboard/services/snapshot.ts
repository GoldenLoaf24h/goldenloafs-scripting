import type {
  DashboardSnapshot,
  MagpieConnectionConfig,
  WidgetSnapshotPayload,
  MagpieSettings,
} from "../models/types"
import { buildDemoSnapshot } from "../utils/demo"
import { computeCacheHitRatio } from "../utils/format"
import { MagpieRemoteClient } from "./magpie_client"
import {
  normalizeAgentControls,
  normalizeContext,
  normalizeCooldowns,
  normalizeGroups,
  normalizeMcp,
  normalizeProviders,
  normalizeQuotaCards,
  normalizeTraces,
} from "./normalizers"

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message
  return String(err ?? "未知错误")
}

export async function fetchDashboardSnapshot(
  config: MagpieConnectionConfig | null,
  settings: MagpieSettings
): Promise<DashboardSnapshot> {
  if (!config || settings.demoMode) {
    return buildDemoSnapshot(settings.period)
  }

  const client = new MagpieRemoteClient(config)
  const partialErrors: string[] = []
  const period = settings.period

  async function guard<T>(label: string, task: () => Promise<T>): Promise<T | null> {
    try {
      return await task()
    } catch (err) {
      partialErrors.push(`${label}：${messageOf(err)}`)
      return null
    }
  }

  const [state, traffic, usage, saved, heatmap, quotasRaw, historyRaw, traceRaw, contextRaw, mcpRaw, groupsRaw, providersRaw] =
    await Promise.all([
      guard("状态", () => client.getState()),
      guard("网络流量", () => client.getTraffic()),
      guard("用量", () => client.getUsage(period)),
      guard("省钱统计", () => client.getGroupsSaved(period)),
      guard("热力图", () => client.getHeatmap(78)),
      guard("订阅额度", () => client.getQuotas()),
      guard("额度历史", () => client.getQuotaHistory(45)),
      guard("实时轨迹", () => client.getTrace(0)),
      guard("上下文健康", () => client.getContext(7)),
      guard("MCP 监控", () => client.getMcpUsage(period)),
      guard("路由组", () => client.getGroups()),
      guard("供应商", () => client.getProviders()),
    ])

  const trace = normalizeTraces(traceRaw)
  const quotas = normalizeQuotaCards(quotasRaw, settings.pinnedQuotaKeys)
  const providers = normalizeProviders(providersRaw?.providers)

  const snapshot: DashboardSnapshot = {
    fetchedAt: new Date().toISOString(),
    period,
    isDemo: false,
    fxRate: Number(state?.fx?.rate || 6.7),
    gatewayPaused: Boolean(state?.settings?.gatewayPaused),
    servedModelsCount: Number(state?.served || 0),
    traffic: traffic || { up: 0, down: 0, requests: 0 },
    usage:
      usage || {
        period,
        calls: 0,
        errors: 0,
        input: 0,
        output: 0,
        cache_read: 0,
        cost: 0,
        series: [],
      },
    saved:
      saved || {
        period,
        cost: 0,
        alone: 0,
        calls: 0,
        groups: [],
        days: [],
      },
    heatmap: Array.isArray(heatmap?.days) ? heatmap.days : [],
    quotas,
    quotaHistory: Array.isArray(historyRaw) ? historyRaw : [],
    cooldowns: normalizeCooldowns(providers),
    agents: normalizeAgentControls(state?.agents, state?.options, state?.optionLists),
    groups: normalizeGroups(groupsRaw),
    providers,
    traces: trace.items,
    traceSeq: trace.seq,
    traceTotals: trace.totals,
    contextAgents: normalizeContext(contextRaw),
    mcp: normalizeMcp(mcpRaw),
    partialErrors,
  }
  return snapshot
}

export function buildWidgetPayload(
  snapshot: DashboardSnapshot,
  settings: MagpieSettings,
  previous?: WidgetSnapshotPayload | null
): WidgetSnapshotPayload {
  const preservePreviousToday =
    snapshot.period !== "today" && previous && previous.isDemo === snapshot.isDemo

  const usage = snapshot.usage
  const todayCalls = preservePreviousToday ? previous.todayCalls : Number(usage.calls || 0)
  const todayErrors = preservePreviousToday ? previous.todayErrors : Number(usage.errors || 0)
  const todayCostUsd = preservePreviousToday ? previous.todayCostUsd : Number(usage.cost || 0)
  const todaySavedUsd = preservePreviousToday
    ? previous.todaySavedUsd
    : Math.max(0, Number(snapshot.saved.alone || 0) - Number(snapshot.saved.cost || 0))
  const cacheRatio = preservePreviousToday
    ? previous.todayCacheRatio
    : computeCacheHitRatio(usage.input, usage.cache_read)
  const avgTtft =
    preservePreviousToday
      ? previous.todayAvgTtftMs
      : usage.timed && usage.timed > 0 && usage.ttft_ms
      ? usage.ttft_ms / usage.timed
      : 0
  const todaySeries = preservePreviousToday
    ? previous.todaySeries
    : (usage.series || []).map((s) => ({
        label: s.label,
        calls: Number(s.calls || 0),
        cost: Number(s.cost || 0),
      }))

  return {
    fetchedAt: snapshot.fetchedAt,
    isDemo: snapshot.isDemo,
    currency: settings.currency,
    fxRate: snapshot.fxRate,
    palette: settings.palette,
    transparentStyle: settings.widgetTransparentStyle,
    privacyMask: settings.privacyMask,
    gatewayPaused: snapshot.gatewayPaused,
    activeRequests: Number(snapshot.traffic.requests || 0),
    todayCalls,
    todayErrors,
    todayCostUsd,
    todaySavedUsd,
    todayCacheRatio: cacheRatio,
    todayAvgTtftMs: avgTtft,
    todaySeries,
    cooldownCount: snapshot.cooldowns.length,
    quotas: snapshot.quotas,
  }
}
