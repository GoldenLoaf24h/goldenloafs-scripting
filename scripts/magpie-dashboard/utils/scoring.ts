import type { DashboardSnapshot, NormalizedQuotaCard } from "../models/types"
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

  // 1. Stability (30%): error rate, retry overhead, and active cooldown penalties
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

  // 2. Cost & Cache Efficiency (30%): routing savings ratio + prompt cache hit ratio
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

  // 3. Velocity (20%): TTFT curve + decode tok/s throughput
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

  // 4. Quota Runway (20%): average remaining headroom + critical low-quota penalty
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
 * Evaluates quota urgency score for quick prioritization.
 */
export function quotaUrgencyLabel(quota: NormalizedQuotaCard): string | null {
  if (!quota.hasRealWindows) return null
  if (quota.isExhausted || quota.worstRemainingPercent <= 0) return "已耗尽"
  if (quota.worstRemainingPercent <= 15) return "极速预警"
  if (quota.worstRemainingPercent <= 35) return "偏紧"
  return null
}
