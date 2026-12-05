import type { CurrencyCode, UsagePeriod } from "../models/types"

export function formatMoney(
  usdAmount: number,
  currency: CurrencyCode,
  fxRate = 6.7
): string {
  const safeUsd = Number.isFinite(usdAmount) ? Math.max(0, usdAmount) : 0
  const rate = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 6.7
  const val = currency === "CNY" ? safeUsd * rate : safeUsd
  const sym = currency === "CNY" ? "¥" : "$"
  if (val === 0) return `${sym}0`
  if (val < 0.01) return `${sym}<0.01`
  if (val < 10) return `${sym}${val.toFixed(2)}`
  if (val < 1000) return `${sym}${val.toFixed(1)}`
  if (val < 10000) return `${sym}${(val / 1000).toFixed(2)}k`
  return `${sym}${(val / 1000).toFixed(1)}k`
}

export function formatCount(n: number): string {
  const v = Number.isFinite(n) ? Math.max(0, n) : 0
  if (v >= 100_000_000) return `${(v / 100_000_000).toFixed(2)} 亿`
  if (v >= 10_000) return `${(v / 10_000).toFixed(v >= 100_000 ? 1 : 2)} 万`
  if (v >= 1000) return v.toLocaleString("en-US")
  return `${Math.round(v)}`
}

export function formatTokensCompact(n: number): string {
  const v = Number.isFinite(n) ? Math.max(0, n) : 0
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return `${Math.round(v)}`
}

export function formatBytes(bytes: number): string {
  const v = Number.isFinite(bytes) ? Math.max(0, bytes) : 0
  if (v >= 1024 ** 3) return `${(v / 1024 ** 3).toFixed(1)} GB`
  if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(1)} MB`
  if (v >= 1024) return `${(v / 1024).toFixed(0)} KB`
  return `${Math.round(v)} B`
}

export function formatLatency(ms: number): string {
  const v = Number.isFinite(ms) ? Math.max(0, ms) : 0
  if (v <= 0) return "—"
  if (v < 1000) return `${Math.round(v)}ms`
  if (v < 60_000) return `${(v / 1000).toFixed(1)}s`
  const mins = Math.floor(v / 60_000)
  const secs = Math.round((v % 60_000) / 1000)
  return `${mins}m${secs}s`
}

export function paceDescriptor(avgTtftMs: number): { label: string; tone: "sage" | "accent" | "amber" } {
  if (avgTtftMs <= 0) return { label: "待测", tone: "accent" }
  if (avgTtftMs <= 1800) return { label: "响应敏捷", tone: "sage" }
  if (avgTtftMs <= 5000) return { label: "响应平稳", tone: "accent" }
  return { label: "等待偏长", tone: "amber" }
}

export function formatDecodeSpeed(decodeOut?: number, decodeMs?: number): string {
  if (!decodeOut || !decodeMs || decodeMs <= 0) return "—"
  const tps = decodeOut / (decodeMs / 1000)
  if (!Number.isFinite(tps) || tps <= 0) return "—"
  return `${Math.round(tps)} tok/s`
}

export function computeCacheHitRatio(input?: number, cacheRead?: number): number {
  const i = Math.max(0, input || 0)
  const c = Math.max(0, cacheRead || 0)
  const total = i + c
  if (total <= 0) return 0
  return Math.min(1, Math.max(0, c / total))
}

export function formatCountdown(resetSecs?: number, resetsAt?: string): string {
  let secs = typeof resetSecs === "number" && Number.isFinite(resetSecs) ? resetSecs : -1
  if (secs < 0 && resetsAt) {
    const target = Date.parse(resetsAt)
    if (Number.isFinite(target)) {
      secs = Math.max(0, Math.floor((target - Date.now()) / 1000))
    }
  }
  if (secs < 0) return "长期有效"
  if (secs === 0) return "即将回满"
  if (secs > 365 * 86400) return "长期有效"
  const days = Math.floor(secs / 86400)
  const hours = Math.floor((secs % 86400) / 3600)
  const mins = Math.floor((secs % 3600) / 60)
  if (days >= 1) return hours > 0 ? `${days}天${hours}时后回满` : `${days}天后回满`
  if (hours >= 1) return mins > 0 ? `${hours}时${mins}分后回满` : `${hours}小时后回满`
  return `${Math.max(1, mins)}分钟后回满`
}

export function formatCountdownShort(resetSecs?: number, resetsAt?: string): string {
  let secs = typeof resetSecs === "number" && Number.isFinite(resetSecs) ? resetSecs : -1
  if (secs < 0 && resetsAt) {
    const target = Date.parse(resetsAt)
    if (Number.isFinite(target)) {
      secs = Math.max(0, Math.floor((target - Date.now()) / 1000))
    }
  }
  if (secs < 0 || secs > 365 * 86400) return ""
  if (secs === 0) return "即将重置"
  const days = Math.floor(secs / 86400)
  const hours = Math.floor((secs % 86400) / 3600)
  const mins = Math.floor((secs % 3600) / 60)
  if (days >= 1) return `${days}d${hours > 0 ? `${hours}h` : ""}`
  if (hours >= 1) return `${hours}h${mins > 0 ? `${mins}m` : ""}`
  return `${Math.max(1, mins)}m`
}

export function relativeTimeText(iso?: string): string {
  if (!iso) return "尚未同步"
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return "刚刚"
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 15) return "刚刚"
  if (diffSec < 60) return `${diffSec}秒前`
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}小时前`
  return `${Math.floor(hours / 24)}天前`
}

export function formatClockHHMM(iso?: string): string {
  if (!iso) return "--:--"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "--:--"
  const hh = String(d.getHours()).padStart(2, "0")
  const mm = String(d.getMinutes()).padStart(2, "0")
  return `${hh}:${mm}`
}

export function maskIdentity(value: string | undefined, enabled: boolean): string {
  if (!value) return ""
  if (!enabled) return value
  const trimmed = value.trim()
  if (trimmed.includes("@")) {
    const [local, domain] = trimmed.split("@")
    const visible = local.slice(0, Math.min(2, local.length))
    return `${visible}•••@${domain}`
  }
  if (trimmed.length <= 4) return "••••"
  return `${trimmed.slice(0, 2)}•••${trimmed.slice(-2)}`
}

export function friendlyPeriodLabel(period: UsagePeriod): string {
  if (period === "today") return "今日"
  if (period === "7d") return "近 7 天"
  return "近 30 天"
}

export function friendlyWindowName(raw: string): string {
  const low = (raw || "").toLowerCase().trim()
  if (low === "5 hours" || low === "5h") return "5 小时窗"
  if (low === "7 days" || low === "7d" || low === "weekly") return "7 天周窗"
  if (low === "daily" || low === "24 hours") return "每日窗"
  if (low === "credits") return "月度积分"
  if (low.includes("add-on")) return "附加积分"
  if (low.includes("5 hours")) return raw.replace(/5 hours/i, "5h")
  if (low.includes("7 days")) return raw.replace(/7 days/i, "7天")
  return raw || "主力额度"
}

export function friendlyRoutingMode(mode?: string | null): string {
  switch ((mode || "").toLowerCase()) {
    case "expiring":
    case "smart":
      return "临期优先"
    case "fast":
      return "极速优先"
    case "order":
      return "顺位兜底"
    case "usage":
      return "均衡消耗"
    case "pace":
      return "节奏平滑"
    case "rotate":
      return "轮询分配"
    case "weight":
      return "权重分配"
    case "manual":
      return "手动指定"
    default:
      return "智能调度"
  }
}

export function friendlyContextShareName(key: string): string {
  switch (key) {
    case "chat":
      return "对话"
    case "files":
      return "文件"
    case "results":
      return "工具返回"
    case "system":
      return "系统指令"
    case "tools":
      return "工具定义"
    case "skills":
      return "技能"
    case "memory":
      return "记忆"
    default:
      return key
  }
}

export function contextHealthSummary(score: number): { label: string; tone: "sage" | "accent" | "amber" | "coral" } {
  if (score >= 88) return { label: "轻盈高效", tone: "sage" }
  if (score >= 70) return { label: "状态健康", tone: "accent" }
  if (score >= 50) return { label: "略显臃肿", tone: "amber" }
  return { label: "需要瘦身", tone: "coral" }
}

export function shortModelName(raw?: string): string {
  if (!raw) return "未指定"
  const clean = raw.replace(/^group\//, "路由 · ")
  if (clean.includes("/") && !clean.startsWith("路由")) {
    const parts = clean.split("/")
    return parts[parts.length - 1]
  }
  return clean
}

/**
 * 智能解析用户粘贴的 Magpie 远程地址：
 * 支持直接粘贴完整链接 `https://magpie-admin.example.com/?k=xxxx`，
 * 自动分离 baseUrl 与 webKey，避免手动拆参数。
 */
export function parseMagpieConnectionInput(
  rawUrl: string,
  existingKey = ""
): { baseUrl: string; webKey: string; cookieName: string } {
  let input = (rawUrl || "").trim()
  let extractedKey = (existingKey || "").trim()

  if (input && !/^https?:\/\//i.test(input)) {
    input = `https://${input}`
  }

  let port = "3430"
  try {
    const matchQuery = input.match(/[?&]k=([A-Za-z0-9._~-]+)/)
    if (matchQuery && matchQuery[1]) {
      extractedKey = matchQuery[1]
    }
    // Strip query string and hash
    const cleanBase = input.split("?")[0].split("#")[0].replace(/\/+$/, "")
    const portMatch = cleanBase.match(/^https?:\/\/[^/]+:(\d+)$/i)
    if (portMatch && portMatch[1]) {
      port = portMatch[1]
    }
    return {
      baseUrl: cleanBase,
      webKey: extractedKey,
      cookieName: `magpie_web_${port}`,
    }
  } catch {
    return {
      baseUrl: input.replace(/\/+$/, ""),
      webKey: extractedKey,
      cookieName: "magpie_web_3430",
    }
  }
}
