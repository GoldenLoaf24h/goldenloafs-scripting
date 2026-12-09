import { Widget } from "scripting"
import type {
  DashboardSnapshot,
  MagpieConnectionConfig,
  MagpieSettings,
  QuotaSortMode,
  UsagePeriod,
  WidgetSnapshotPayload,
} from "../models/types"
import { parseMagpieConnectionInput } from "./format"

const SETTINGS_KEY = "magpie-dashboard:settings:v1"
const WIDGET_SNAPSHOT_KEY = "magpie-dashboard:widget-snapshot:v2"
const OVERVIEW_CACHE_KEY = "magpie-dashboard:overview-cache:v1"
const KEYCHAIN_CONNECTION = "magpie-dashboard:connection:v2"
const KEYCHAIN_WEB_KEY = "magpie-dashboard:web-key:v1"
const KEYCHAIN_BASE_URL = "magpie-dashboard:base-url:v1"

export const DEFAULT_SETTINGS: MagpieSettings = {
  baseUrl: "",
  reduceMotion: false,
  currency: "CNY",
  period: "today",
  privacyMask: true,
  demoMode: false,
  autoPollSeconds: 30,
  widgetTransparentStyle: "auto",
  widgetRefreshMinutes: 20,
  pinnedQuotaKeys: [],
  quotaSortMode: "abundant",
}

function clampSetting(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback
}

function normalizeSortMode(mode: unknown): QuotaSortMode {
  return mode === "urgent" || mode === "pinned" || mode === "name" ? mode : "abundant"
}

export function loadSettings(): MagpieSettings {
  try {
    const saved = Storage.get<Partial<MagpieSettings>>(SETTINGS_KEY)
    if (saved && typeof saved === "object") {
      const settings = { ...DEFAULT_SETTINGS, ...saved }
      return {
        baseUrl: typeof settings.baseUrl === "string" ? parseMagpieConnectionInput(settings.baseUrl).baseUrl : "",
        currency: settings.currency === "USD" ? "USD" : "CNY",
        period: settings.period === "7d" || settings.period === "30d" ? settings.period : "today",
        demoMode: settings.demoMode === true,
        privacyMask: settings.privacyMask !== false,
        reduceMotion: settings.reduceMotion === true,
        autoPollSeconds: settings.autoPollSeconds === 0 ? 0 : clampSetting(settings.autoPollSeconds, 10, 300, 30),
        widgetRefreshMinutes: clampSetting(settings.widgetRefreshMinutes, 10, 1440, 20),
        widgetTransparentStyle:
          settings.widgetTransparentStyle === "clear" || settings.widgetTransparentStyle === "frosted"
            ? settings.widgetTransparentStyle
            : "auto",
        pinnedQuotaKeys: Array.isArray(settings.pinnedQuotaKeys)
          ? settings.pinnedQuotaKeys.filter((key) => typeof key === "string")
          : [],
        quotaSortMode: normalizeSortMode(settings.quotaSortMode),
      }
    }
  } catch {}
  return { ...DEFAULT_SETTINGS }
}

export function saveSettings(next: MagpieSettings): boolean {
  try {
    const clean: MagpieSettings = {
      baseUrl: typeof next.baseUrl === "string" ? parseMagpieConnectionInput(next.baseUrl).baseUrl : "",
      reduceMotion: next.reduceMotion === true,
      currency: next.currency === "USD" ? "USD" : "CNY",
      period: next.period === "7d" || next.period === "30d" ? next.period : "today",
      privacyMask: next.privacyMask !== false,
      demoMode: next.demoMode === true,
      autoPollSeconds: next.autoPollSeconds === 0 ? 0 : clampSetting(next.autoPollSeconds, 10, 300, 30),
      widgetTransparentStyle:
        next.widgetTransparentStyle === "clear" || next.widgetTransparentStyle === "frosted"
          ? next.widgetTransparentStyle
          : "auto",
      widgetRefreshMinutes: clampSetting(next.widgetRefreshMinutes, 10, 1440, 20),
      pinnedQuotaKeys: Array.isArray(next.pinnedQuotaKeys)
        ? [...new Set(next.pinnedQuotaKeys.filter((k) => typeof k === "string" && k.length > 0))]
        : [],
      quotaSortMode: normalizeSortMode(next.quotaSortMode),
    }
    return Storage.set(SETTINGS_KEY, clean)
  } catch {
    return false
  }
}

let widgetReloadTimer: ReturnType<typeof setTimeout> | null = null

export function requestWidgetReload(delayMs = 450): void {
  if (widgetReloadTimer !== null) clearTimeout(widgetReloadTimer)
  widgetReloadTimer = setTimeout(() => {
    widgetReloadTimer = null
    try {
      Widget.reloadAll()
    } catch {}
  }, Math.max(0, delayMs))
}

export function loadConnectionConfig(): MagpieConnectionConfig | null {
  try {
    const saved = Keychain.get(KEYCHAIN_CONNECTION)
    if (saved === "disabled") return null
    const value = saved
      ? JSON.parse(saved)
      : { baseUrl: Keychain.get(KEYCHAIN_BASE_URL), webKey: Keychain.get(KEYCHAIN_WEB_KEY) }
    const config = parseMagpieConnectionInput(value?.baseUrl || "", value?.webKey || "")
    return config.baseUrl && config.webKey ? config : null
  } catch {
    return null
  }
}

export function saveConnectionConfig(config: MagpieConnectionConfig): boolean {
  try {
    return Keychain.set(KEYCHAIN_CONNECTION, JSON.stringify(config))
  } catch {
    return false
  }
}

export function clearConnectionConfig(): boolean {
  try {
    if (!Keychain.set(KEYCHAIN_CONNECTION, "disabled")) return false
    Keychain.remove(KEYCHAIN_BASE_URL)
    Keychain.remove(KEYCHAIN_WEB_KEY)
    return true
  } catch {
    return false
  }
}

export function loadWidgetSnapshot(): WidgetSnapshotPayload | null {
  try {
    const saved = Storage.get<WidgetSnapshotPayload>(WIDGET_SNAPSHOT_KEY)
    if (saved && typeof saved === "object" && Array.isArray(saved.quotas)) {
      return saved
    }
  } catch {}
  return null
}

export function isCurrentWidgetSource(config: MagpieConnectionConfig | null, demoMode: boolean): boolean {
  if (loadSettings().demoMode !== demoMode) return false
  const latest = loadConnectionConfig()
  return demoMode || Boolean(config && latest?.baseUrl === config.baseUrl && latest.webKey === config.webKey)
}

export function saveWidgetSnapshot(snapshot: WidgetSnapshotPayload): boolean {
  try {
    return Storage.set(WIDGET_SNAPSHOT_KEY, snapshot)
  } catch {
    return false
  }
}

export function clearWidgetSnapshot(): void {
  try {
    Storage.remove(WIDGET_SNAPSHOT_KEY)
  } catch {}
}

interface StoredOverviewCache {
  origin: string
  period: UsagePeriod
  savedAt: number
  snapshot: DashboardSnapshot
}

export function loadOverviewCache(origin: string, period: UsagePeriod): DashboardSnapshot | null {
  try {
    const saved = Storage.get<StoredOverviewCache>(OVERVIEW_CACHE_KEY)
    if (
      saved &&
      saved.origin === origin &&
      saved.period === period &&
      saved.snapshot &&
      typeof saved.snapshot === "object" &&
      Date.now() - Number(saved.savedAt || 0) < 12 * 3600_000
    ) {
      return saved.snapshot
    }
  } catch {}
  return null
}

export function saveOverviewCache(origin: string, snapshot: DashboardSnapshot): boolean {
  try {
    const compact: DashboardSnapshot = {
      ...snapshot,
      usage: {
        ...snapshot.usage,
        series: (snapshot.usage.series ?? []).slice(-24),
        models: (snapshot.usage.models ?? []).slice(0, 12),
      },
      saved: {
        ...snapshot.saved,
        days: (snapshot.saved.days ?? []).slice(-14),
      },
      heatmap: [],
      quotaHistory: [],
      traces: [],
      contextAgents: [],
      mcp: null,
      detailsPending: false,
    }
    return Storage.set(OVERVIEW_CACHE_KEY, {
      origin,
      period: snapshot.period,
      savedAt: Date.now(),
      snapshot: compact,
    } satisfies StoredOverviewCache)
  } catch {
    return false
  }
}

export function clearOverviewCache(): void {
  try {
    Storage.remove(OVERVIEW_CACHE_KEY)
  } catch {}
}
