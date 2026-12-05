import { Script, Widget } from "scripting"
import "./app_intents"
import { buildWidgetPayload, fetchDashboardSnapshot } from "./services/snapshot"
import { buildDemoSnapshot } from "./utils/demo"
import {
  loadConnectionConfig,
  loadSettings,
  loadWidgetSnapshot,
  saveWidgetSnapshot,
} from "./utils/storage"
import { WidgetRootView } from "./widgets/WidgetViews"

async function run() {
  try {
    const settings = loadSettings()
    const conn = loadConnectionConfig()
    let payload = loadWidgetSnapshot()
    const intervalMinutes = Math.max(10, settings.widgetRefreshMinutes || 20)

    if (settings.demoMode) {
      payload = buildWidgetPayload(buildDemoSnapshot("today"), settings)
      saveWidgetSnapshot(payload)
    } else if (conn) {
      const now = Date.now()
      const fetchedAtMs = payload?.fetchedAt ? Date.parse(payload.fetchedAt) : 0
      const staleThresholdMs = Math.min(4 * 60_000, intervalMinutes * 60_000)
      const isStale = !payload || !fetchedAtMs || now - fetchedAtMs >= staleThresholdMs

      if (isStale) {
        try {
          const fresh = await Promise.race([
            fetchDashboardSnapshot(conn, { ...settings, period: "today" }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("widget refresh timeout")), 8500)
            ),
          ])
          payload = buildWidgetPayload(fresh, settings)
          saveWidgetSnapshot(payload)
        } catch {
          // 网络波动或超时时平滑沿用本地缓存快照
        }
      }
    }

    if (!payload) {
      payload = buildWidgetPayload(buildDemoSnapshot("today"), settings)
    } else {
      // 确保始终采用用户最新的配色、币种与透明策略
      payload = {
        ...payload,
        palette: settings.palette,
        currency: settings.currency,
        transparentStyle: settings.widgetTransparentStyle,
        privacyMask: settings.privacyMask,
      }
    }

    Widget.present(<WidgetRootView payload={payload} />, {
      reloadPolicy: {
        policy: "after",
        date: new Date(Date.now() + intervalMinutes * 60_000),
      },
    })
  } catch (err) {
    console.warn("[Magpie Widget] Render error:", err)
  }
  Script.exit()
}

void run()
