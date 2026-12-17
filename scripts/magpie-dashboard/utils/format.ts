import type { CurrencyCode, UsagePeriod } from "../models/types"

export function convertUsdAmount(
  usd: number,
  currency: CurrencyCode,
  fxRate: number
): number {
  const safeUsd = Number.isFinite(usd) ? Math.max(0, usd) : 0
  const safeRate = Number.isFinite(fxRate) && fxRate > 0 ? fxRate : 6.7
  return currency === "CNY" ? safeUsd * safeRate : safeUsd
}

export function formatDisplayCurrency(
  amount: number,
  currency: CurrencyCode
): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0
  const symbol = currency === "CNY" ? "¥" : "$"
  if (safe >= 1000) return `${symbol}${safe.toFixed(0)}`
  if (safe >= 100) return `${symbol}${safe.toFixed(1)}`
  return `${symbol}${safe.toFixed(2)}`
}

export function localDateKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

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
  const i = typeof input === "number" && Number.isFinite(input) ? Math.max(0, input) : 0
  const c = typeof cacheRead === "number" && Number.isFinite(cacheRead) ? Math.max(0, cacheRead) : 0
  const total = i + c
  if (total <= 0) return 0
  return Math.min(1, Math.max(0, c / total))
}

export function formatCountdown(resetSecs?: number, resetsAt?: string): string {
  const secs = secondsToReset(resetSecs, resetsAt)
  if (secs < 0 || secs > 365 * 86400) return "无重置时间"
  if (secs === 0) return "重置时间已到 · 等待更新"
  const days = Math.floor(secs / 86400)
  const hours = Math.floor((secs % 86400) / 3600)
  const mins = Math.floor((secs % 3600) / 60)
  if (days >= 1) return hours > 0 ? `${days}天${hours}时后回满` : `${days}天后回满`
  if (hours >= 1) return mins > 0 ? `${hours}时${mins}分后回满` : `${hours}小时后回满`
  return `${Math.max(1, mins)}分钟后回满`
}

export function formatCountdownShort(resetSecs?: number, resetsAt?: string): string {
  const secs = secondsToReset(resetSecs, resetsAt)
  if (secs < 0 || secs > 365 * 86400) return ""
  if (secs === 0) return "待更新"
  const days = Math.floor(secs / 86400)
  const hours = Math.floor((secs % 86400) / 3600)
  const mins = Math.floor((secs % 3600) / 60)
  if (days >= 1) return `${days}d${hours > 0 ? `${hours}h` : ""}`
  if (hours >= 1) return `${hours}h${mins > 0 ? `${mins}m` : ""}`
  return `${Math.max(1, mins)}m`
}

function secondsToReset(resetSecs?: number, resetsAt?: string): number {
  const target = resetsAt ? Date.parse(resetsAt) : NaN
  if (Number.isFinite(target)) return Math.max(0, Math.ceil((target - Date.now()) / 1000))
  return typeof resetSecs === "number" && Number.isFinite(resetSecs) ? resetSecs : -1
}

export function subscriptionStatus(until?: string): string {
  if (typeof until !== "string" || !until.trim()) return "有效期未知"
  const trimmed = until.trim()
  const date = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T23:59:59` : trimmed
  const expires = Date.parse(date)
  if (!Number.isFinite(expires)) return "有效期未知"
  const now = new Date()
  if (expires < now.getTime()) return "有效期已过"
  if (localDateKey(new Date(expires)) === localDateKey(now)) return "今天到期"
  const diffDays = Math.ceil((expires - now.getTime()) / 86_400_000)
  if (diffDays > 365 * 50) return "长期有效"
  if (diffDays <= 60) return `剩余 ${diffDays} 天 · 至 ${trimmed.slice(0, 10)}`
  return `至 ${trimmed.slice(0, 10)}`
}

export function relativeTimeText(iso?: string): string {
  if (!iso) return "尚未同步"
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return "同步时间未知"
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 15) return "刚刚"
  if (diffSec < 60) return `${diffSec}秒前`
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return `${mins}分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}小时前`
  return `${Math.floor(hours / 24)}天前`
}

export function formatClockHHMMSS(iso?: string): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  const hh = String(d.getHours()).padStart(2, "0")
  const mm = String(d.getMinutes()).padStart(2, "0")
  const ss = String(d.getSeconds()).padStart(2, "0")
  return `${hh}:${mm}:${ss}`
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
  if (typeof value !== "string" || !value) return ""
  if (!enabled) return value
  const trimmed = value.trim()
  if (!trimmed) return ""
  if (trimmed.includes("@")) {
    const at = trimmed.lastIndexOf("@")
    const local = Array.from(trimmed.slice(0, at))
    const domain = trimmed.slice(at + 1)
    const visible = local.slice(0, Math.min(2, Math.max(0, local.length - 1))).join("")
    return `${visible}•••@${domain}`
  }
  const chars = Array.from(trimmed)
  if (chars.length <= 1) return "•"
  if (chars.length === 2) return `${chars[0]}•`
  if (chars.length <= 4) return `${chars[0]}${"•".repeat(chars.length - 1)}`
  return `${chars.slice(0, 2).join("")}•••${chars.slice(-2).join("")}`
}

export function friendlyPeriodLabel(period: UsagePeriod): string {
  if (period === "today") return "今日"
  if (period === "7d") return "近 7 天"
  return "近 30 天"
}

export function spacedChartLabels(labels: string[]): string[] {
  const unique = [...new Set(labels)]
  if (unique.length <= 4) return unique
  return Array.from({ length: 4 }, (_, index) => unique[Math.round(index * (unique.length - 1) / 3)])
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
 * 支持直接粘贴完整链接 `https://host.ts.net:3430/?k=xxxx` 或局域网/Tailscale IP 链接，
 * 自动分离 baseUrl 与 webKey，避免手动拆参数。
 */
export function parseMagpieConnectionInput(
  rawUrl: string,
  existingKey = ""
): { baseUrl: string; webKey: string; cookieName: string } {
  const input = rawUrl.trim()
  const invalid = { baseUrl: "", webKey: "", cookieName: "magpie_web_3430" }
  if (!input || /[\r\n\\]/.test(input)) return invalid
  try {
    const url = new URL(input.includes("://") ? input : `https://${input}`)
    if (!url.hostname || url.username || url.password || url.pathname !== "/") return invalid
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocalHost(url.hostname))) return invalid
    const key = (url.searchParams.get("k") ?? existingKey).trim()
    return { baseUrl: url.origin, webKey: /^[\w.~=-]+$/.test(key) ? key : "", cookieName: `magpie_web_${url.port || "3430"}` }
  } catch {
    return invalid
  }
}

export function isLocalHost(host: string): boolean {
  const name = host.toLowerCase().replace(/\.$/, "")
  if (
    name === "localhost" ||
    name === "[::1]" ||
    name.endsWith(".local") ||
    name.endsWith(".ts.net") ||
    name.startsWith("[fd7a:115c:a1e0:")
  ) {
    return true
  }
  const parts = name.split(".")
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return false
  const [first, second] = parts.map(Number)
  return (
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 192 && second === 168) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 169 && second === 254)
  )
}
