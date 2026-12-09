import type {
  DashboardSnapshot,
  MagpieHeatmapDay,
  MagpieProviderEntry,
  MagpieUsageResponse,
  NormalizedQuotaCard,
  QuotaSortMode,
} from "../models/types"
import type { Color } from "scripting"
import { computeCacheHitRatio } from "./format"
import { SystemTint } from "./theme"

export interface ScoreDimension {
  key: "stability" | "efficiency" | "velocity" | "runway"
  label: string
  score: number
  detail: string
  color: Color
}

export interface GatewayIntelligence {
  total: number
  grade: "S" | "A+" | "A" | "B" | "C"
  gradeColor: Color
  headline: string
  dimensions: ScoreDimension[]
}

export interface ProviderAffinity {
  score: number
  label: string
  color: Color
}

export interface ProviderQuotaGroup {
  groupKey: string
  providerId: string
  displayName: string
  icon?: string
  accounts: NormalizedQuotaCard[]
  hasRealWindows: boolean
  avgRemainingPercent: number
  maxRemainingPercent: number
  minRemainingPercent: number
  exhaustedCount: number
  pinnedCount: number
  anyPinned: boolean
}

export interface VendorProviderGroup {
  groupKey: string
  vendorId: string
  displayName: string
  icon?: string
  providers: MagpieProviderEntry[]
  readyCount: number
  offCount: number
  cooldownCount: number
  totalModels: number
}

export interface SpectrumSegment {
  key: string
  label: string
  tokens: number
  fraction: number
  color: Color
}

export interface HeatmapSummary {
  weeks: Array<Array<{ date: string; calls: number; tokens: number; cost: number; level: 0 | 1 | 2 | 3 | 4 }>>
  totalCalls: number
  activeDays: number
  peakDay?: { date: string; calls: number }
}

export const QUOTA_SORT_LABELS: Record<QuotaSortMode, string> = {
  abundant: "充足优先",
  urgent: "告急优先",
  pinned: "置顶优先",
  name: "名称排序",
}

function clamp(n: number, min = 0, max = 100): number {
  if (!Number.isFinite(n)) return min
  return Math.max(min, Math.min(max, n))
}

function scoreColor(score: number): Color {
  if (score >= 88) return SystemTint.good
  if (score >= 72) return SystemTint.accent
  if (score >= 55) return SystemTint.warn
  return SystemTint.danger
}

/**
 * Multi-factor algorithmic scoring engine synthesizing real Magpie telemetry
 * into a 0–100 Gateway Efficiency Index across 4 orthogonal dimensions.
 */
export function computeGatewayIntelligence(snapshot: DashboardSnapshot): GatewayIntelligence {
  const { usage, saved, quotas, cooldowns } = snapshot

  // 1. Stability (30%)
  const calls = Math.max(0, usage.calls || 0)
  const errorRate = calls > 0 ? (usage.errors || 0) / calls : 0
  const retryRate = calls > 0 ? (usage.retried || 0) / calls : 0
  const cooldownPenalty = Math.min(28, cooldowns.length * 7)
  const stability = Math.round(
    clamp(100 - errorRate * 260 - retryRate * 65 - cooldownPenalty, 15, 100)
  )
  const stabilityDetail =
    calls > 0
      ? `成功率 ${Math.max(0, Math.round((1 - errorRate) * 100))}%${cooldowns.length > 0 ? ` · ${cooldowns.length} 冷却` : ""}`
      : cooldowns.length > 0
        ? `${cooldowns.length} 路冷却中`
        : "运行平稳"

  // 2. Cost & Cache Efficiency (30%)
  const savedUsd = Math.max(0, (saved.alone || 0) - (saved.cost || 0))
  const savedRatio = saved.alone > 0 ? clamp((savedUsd / saved.alone) * 100) : 0
  const cacheHit = computeCacheHitRatio(usage.input, usage.cache_read)
  const cachePct = cacheHit !== null ? clamp(cacheHit * 100) : 0
  const efficiency = Math.round(
    saved.alone > 0 && cacheHit !== null
      ? clamp(42 + savedRatio * 0.42 + cachePct * 0.28, 30, 100)
      : cacheHit !== null
        ? clamp(48 + cachePct * 0.52, 30, 100)
        : saved.alone > 0
          ? clamp(48 + savedRatio * 0.52, 30, 100)
          : 82
  )
  const efficiencyDetail =
    savedRatio > 0 && cacheHit !== null
      ? `省费 ${Math.round(savedRatio)}% · 缓存 ${Math.round(cachePct)}%`
      : cacheHit !== null
        ? `缓存命中 ${Math.round(cachePct)}%`
        : savedRatio > 0
          ? `智能路由省 ${Math.round(savedRatio)}%`
          : "待样本累积"

  // 3. Velocity (20%)
  const avgTtft = usage.timed && usage.timed > 0 ? (usage.ttft_ms || 0) / usage.timed : 0
  const decodeTps =
    usage.decode_ms && usage.decode_ms > 0 && usage.decode_out && usage.decode_out > 0
      ? (usage.decode_out / usage.decode_ms) * 1000
      : 0
  const ttftScore =
    avgTtft <= 0
      ? 85
      : avgTtft <= 900
        ? 100
        : clamp(100 - Math.log2(avgTtft / 900) * 24, 30, 100)
  const tpsScore = decodeTps <= 0 ? 85 : clamp((decodeTps / 65) * 100, 35, 100)
  const velocity = Math.round(clamp(ttftScore * 0.55 + tpsScore * 0.45, 25, 100))
  const velocityDetail =
    avgTtft > 0 && decodeTps > 0
      ? `首字 ${(avgTtft / 1000).toFixed(1)}s · ${Math.round(decodeTps)} tok/s`
      : avgTtft > 0
        ? `首字 ${(avgTtft / 1000).toFixed(1)}s`
        : "待测量"

  // 4. Quota Runway (20%)
  const realQuotas = quotas.filter((q) => q.hasRealWindows)
  const avgRem = realQuotas.length
    ? realQuotas.reduce((sum, q) => sum + q.worstRemainingPercent, 0) / realQuotas.length
    : 85
  const criticalCount = realQuotas.filter((q) => q.isExhausted || q.worstRemainingPercent <= 15).length
  const runway = Math.round(clamp(avgRem - criticalCount * 8, 10, 100))
  const runwayDetail =
    realQuotas.length > 0
      ? `均余 ${Math.round(avgRem)}%${criticalCount > 0 ? ` · ${criticalCount} 告急` : ""}`
      : "无受限窗口"

  const total = Math.round(
    clamp(stability * 0.30 + efficiency * 0.30 + velocity * 0.20 + runway * 0.20, 0, 100)
  )

  const grade: GatewayIntelligence["grade"] =
    total >= 92 ? "S" : total >= 84 ? "A+" : total >= 74 ? "A" : total >= 60 ? "B" : "C"
  const gradeColor = scoreColor(total)

  const headline = snapshot.gatewayPaused
    ? "网关已暂停"
    : total >= 90
      ? "极速最优"
      : total >= 78
        ? "稳健高效"
        : total >= 62
          ? "存在瓶颈"
          : "需立即排查"

  return {
    total,
    grade,
    gradeColor,
    headline,
    dimensions: [
      { key: "stability", label: "链路稳定", score: stability, detail: stabilityDetail, color: scoreColor(stability) },
      { key: "efficiency", label: "省费缓存", score: efficiency, detail: efficiencyDetail, color: scoreColor(efficiency) },
      { key: "velocity", label: "响应速率", score: velocity, detail: velocityDetail, color: scoreColor(velocity) },
      { key: "runway", label: "额度续航", score: runway, detail: runwayDetail, color: scoreColor(runway) },
    ],
  }
}

/**
 * Computes a 0–100 routing affinity score for a merged provider group in the candidate pool.
 */
export function computeProviderAffinity(params: {
  firstRank: number
  status: "running" | "success" | "failed" | "standby"
  avgUsedPercent?: number
  latencyMs?: number
  itemCount: number
}): ProviderAffinity {
  const rankBase = clamp(96 - (params.firstRank - 1) * 4, 52, 96)
  const quotaBonus =
    params.avgUsedPercent !== undefined ? clamp((100 - params.avgUsedPercent) * 0.16, -12, 16) : 4
  const statusAdj =
    params.status === "running"
      ? 8
      : params.status === "success"
        ? 10
        : params.status === "failed"
          ? -38
          : 0
  const speedAdj =
    params.latencyMs && params.latencyMs > 0
      ? params.latencyMs <= 3000
        ? 4
        : params.latencyMs >= 20000
          ? -8
          : 0
      : 0
  const poolDepthBonus = Math.min(6, Math.max(0, params.itemCount - 1) * 2)

  const score = Math.round(clamp(rankBase + quotaBonus + statusAdj + speedAdj + poolDepthBonus, 18, 99))
  return {
    score,
    label: `优选 ${score}`,
    color: scoreColor(score),
  }
}

/**
 * Evaluates quota urgency label for quick prioritization.
 */
export function quotaUrgencyLabel(quota: NormalizedQuotaCard): string | null {
  if (!quota.hasRealWindows) return null
  if (quota.isExhausted || quota.worstRemainingPercent <= 0) return "已耗尽"
  if (quota.worstRemainingPercent <= 15) return "极速预警"
  if (quota.worstRemainingPercent <= 35) return "偏紧"
  return null
}

/**
 * Sorts normalized quota cards by user-selected mode.
 * Default "abundant" surfaces the healthiest/most abundant accounts first.
 */
export function sortQuotasByMode(quotas: NormalizedQuotaCard[], mode: QuotaSortMode): NormalizedQuotaCard[] {
  const copy = [...quotas]
  copy.sort((a, b) => {
    if (mode === "pinned" && a.pinned !== b.pinned) {
      return a.pinned ? -1 : 1
    }
    if (mode === "name") {
      return a.name.localeCompare(b.name) || a.user.localeCompare(b.user)
    }
    if (a.hasRealWindows !== b.hasRealWindows) {
      return a.hasRealWindows ? -1 : 1
    }
    if (mode === "urgent") {
      if (a.isExhausted !== b.isExhausted) return a.isExhausted ? -1 : 1
      return a.worstRemainingPercent - b.worstRemainingPercent || a.name.localeCompare(b.name)
    }
    // "abundant" (and secondary sort for "pinned"): highest remaining % first
    const remDiff = b.primaryWindow.remainingPercent - a.primaryWindow.remainingPercent
    if (Math.abs(remDiff) > 0.5) return remDiff
    return b.worstRemainingPercent - a.worstRemainingPercent || a.name.localeCompare(b.name)
  })
  return copy
}

/**
 * Groups quota accounts by provider into collapsible provider cards, sorted by mode.
 */
export function groupQuotasByProvider(quotas: NormalizedQuotaCard[], mode: QuotaSortMode): ProviderQuotaGroup[] {
  const sorted = sortQuotasByMode(quotas, mode)
  const map = new Map<string, ProviderQuotaGroup>()
  const groups: ProviderQuotaGroup[] = []

  for (const q of sorted) {
    const rawKey = (q.name || q.provider || "unknown").trim().toLowerCase()
    let grp = map.get(rawKey)
    if (!grp) {
      grp = {
        groupKey: `qgrp:${rawKey}`,
        providerId: q.provider,
        displayName: q.name || q.provider,
        icon: q.icon,
        accounts: [],
        hasRealWindows: false,
        avgRemainingPercent: 0,
        maxRemainingPercent: 0,
        minRemainingPercent: 100,
        exhaustedCount: 0,
        pinnedCount: 0,
        anyPinned: false,
      }
      map.set(rawKey, grp)
      groups.push(grp)
    }
    grp.accounts.push(q)
    if (!grp.icon && q.icon) grp.icon = q.icon
    if (q.pinned) {
      grp.pinnedCount++
      grp.anyPinned = true
    }
    if (q.hasRealWindows) {
      grp.hasRealWindows = true
      if (q.isExhausted || q.worstRemainingPercent <= 0) grp.exhaustedCount++
    }
  }

  for (const grp of groups) {
    const real = grp.accounts.filter((a) => a.hasRealWindows)
    if (real.length > 0) {
      const sum = real.reduce((s, a) => s + a.primaryWindow.remainingPercent, 0)
      grp.avgRemainingPercent = Math.round(sum / real.length)
      grp.maxRemainingPercent = Math.round(Math.max(...real.map((a) => a.primaryWindow.remainingPercent)))
      grp.minRemainingPercent = Math.round(Math.min(...real.map((a) => a.worstRemainingPercent)))
    } else {
      grp.avgRemainingPercent = 0
      grp.maxRemainingPercent = 0
      grp.minRemainingPercent = 0
    }
  }

  groups.sort((a, b) => {
    if (mode === "pinned" && a.anyPinned !== b.anyPinned) return a.anyPinned ? -1 : 1
    if (mode === "name") return a.displayName.localeCompare(b.displayName)
    if (a.hasRealWindows !== b.hasRealWindows) return a.hasRealWindows ? -1 : 1
    if (mode === "urgent") {
      return a.minRemainingPercent - b.minRemainingPercent || a.displayName.localeCompare(b.displayName)
    }
    return b.avgRemainingPercent - a.avgRemainingPercent || b.maxRemainingPercent - a.maxRemainingPercent
  })

  return groups
}

/**
 * Groups provider entries by vendor/preset into collapsible vendor cards.
 */
export function groupProvidersByVendor(providers: MagpieProviderEntry[]): VendorProviderGroup[] {
  const map = new Map<string, VendorProviderGroup>()
  const groups: VendorProviderGroup[] = []

  for (const p of providers) {
    const vendorName = (p.preset || p.name || p.id || "unknown").split(/[\s(/（-]/)[0]?.trim() || p.name || p.id
    const key = vendorName.toLowerCase()
    let grp = map.get(key)
    if (!grp) {
      grp = {
        groupKey: `vgrp:${key}`,
        vendorId: p.id,
        displayName: p.name && p.name.length <= 18 ? p.name : vendorName,
        icon: p.icon,
        providers: [],
        readyCount: 0,
        offCount: 0,
        cooldownCount: 0,
        totalModels: 0,
      }
      map.set(key, grp)
      groups.push(grp)
    }
    grp.providers.push(p)
    if (!grp.icon && p.icon) grp.icon = p.icon
    if (p.off) grp.offCount++
    else if (p.ready !== false) grp.readyCount++
    const restLists = p.accountRests ? Object.values(p.accountRests) : []
    const keyRests = (p.keyList ?? []).filter((k) => k.rest).length
    grp.cooldownCount += restLists.reduce((s, arr) => s + (arr?.length || 0), 0) + keyRests
    grp.totalModels += p.models?.length || 0
  }

  groups.sort((a, b) => b.readyCount - a.readyCount || b.providers.length - a.providers.length || a.displayName.localeCompare(b.displayName))
  return groups
}

/**
 * Computes proportional Token Composition segments from usage telemetry.
 */
export function computeTokenSpectrum(usage: MagpieUsageResponse): SpectrumSegment[] {
  const cacheRead = Math.max(0, usage.cache_read || 0)
  const rawInput = Math.max(0, (usage.input || 0) - cacheRead)
  const reasoning = Math.max(0, usage.reasoning || 0)
  const output = Math.max(0, (usage.output || 0) - reasoning)
  const total = cacheRead + rawInput + reasoning + output
  if (total <= 0) return []

  const items: Array<{ key: string; label: string; tokens: number; color: Color }> = [
    { key: "cache", label: "缓存命中", tokens: cacheRead, color: SystemTint.good },
    { key: "input", label: "净输入", tokens: rawInput, color: SystemTint.accent },
    { key: "reasoning", label: "深度思考", tokens: reasoning, color: SystemTint.warn },
    { key: "output", label: "输出生成", tokens: output, color: SystemTint.info },
  ]
  return items
    .filter((i) => i.tokens > 0)
    .map((i) => ({ ...i, fraction: i.tokens / total }))
}

/**
 * Builds a compact 28-day (4x7) activity heatmap matrix from Magpie /api/heatmap data.
 */
export function computeHeatmapSummary(days: MagpieHeatmapDay[]): HeatmapSummary {
  const recent = days.slice(-28)
  if (recent.length === 0) return { weeks: [], totalCalls: 0, activeDays: 0 }

  let maxCalls = 0
  let totalCalls = 0
  let activeDays = 0
  let peakDay: { date: string; calls: number } | undefined

  for (const d of recent) {
    const c = Math.max(0, d.calls || 0)
    totalCalls += c
    if (c > 0) activeDays++
    if (c > maxCalls) {
      maxCalls = c
      peakDay = { date: d.date, calls: c }
    }
  }

  const cells = recent.map((d) => {
    const c = Math.max(0, d.calls || 0)
    const ratio = maxCalls > 0 ? c / maxCalls : 0
    const level: 0 | 1 | 2 | 3 | 4 =
      c <= 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.55 ? 2 : ratio < 0.8 ? 3 : 4
    return { date: d.date, calls: c, tokens: d.tokens || 0, cost: d.cost || 0, level }
  })

  const weeks: HeatmapSummary["weeks"] = []
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7))
  }

  return { weeks, totalCalls, activeDays, peakDay }
}
