import type {
  MagpieConnectionConfig,
  MagpieSettings,
  WidgetSnapshotPayload,
} from "../models/types"

const SETTINGS_KEY = "magpie-dashboard:settings:v1"
const WIDGET_SNAPSHOT_KEY = "magpie-dashboard:widget-snapshot:v1"
const KEYCHAIN_WEB_KEY = "magpie-dashboard:web-key:v1"
const KEYCHAIN_BASE_URL = "magpie-dashboard:base-url:v1"

export const DEFAULT_SETTINGS: MagpieSettings = {
  baseUrl: "",
  palette: "ceramicMist",
  currency: "CNY",
  period: "today",
  privacyMask: true,
  demoMode: false,
  autoPollSeconds: 20,
  widgetTransparentStyle: "auto",
  widgetRefreshMinutes: 20,
  pinnedQuotaKeys: [],
}

export function loadSettings(): MagpieSettings {
  try {
    const saved = Storage.get<Partial<MagpieSettings>>(SETTINGS_KEY)
    if (saved && typeof saved === "object") {
      return { ...DEFAULT_SETTINGS, ...saved }
    }
  } catch {}
  return { ...DEFAULT_SETTINGS }
}

export function saveSettings(next: MagpieSettings): boolean {
  try {
    return Storage.set(SETTINGS_KEY, next)
  } catch {
    return false
  }
}

export function loadConnectionConfig(): MagpieConnectionConfig | null {
  try {
    const baseUrl = Keychain.get(KEYCHAIN_BASE_URL)
    const webKey = Keychain.get(KEYCHAIN_WEB_KEY)
    if (!baseUrl || !webKey) return null
    let port = "3430"
    const match = baseUrl.match(/^https?:\/\/[^/]+:(\d+)$/i)
    if (match && match[1]) port = match[1]
    return {
      baseUrl,
      webKey,
      cookieName: `magpie_web_${port}`,
    }
  } catch {
    return null
  }
}

export function saveConnectionConfig(config: MagpieConnectionConfig): boolean {
  try {
    const baseSaved = Keychain.set(KEYCHAIN_BASE_URL, config.baseUrl)
    const keySaved = Keychain.set(KEYCHAIN_WEB_KEY, config.webKey)
    return Boolean(baseSaved && keySaved)
  } catch {
    return false
  }
}

export function clearConnectionConfig(): void {
  try {
    Keychain.remove(KEYCHAIN_BASE_URL)
    Keychain.remove(KEYCHAIN_WEB_KEY)
  } catch {}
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
