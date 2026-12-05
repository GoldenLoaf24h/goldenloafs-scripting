import { AppIntentManager, AppIntentProtocol, Widget } from "scripting"
import { buildWidgetPayload, fetchDashboardSnapshot } from "./services/snapshot"
import { buildDemoSnapshot } from "./utils/demo"
import {
  loadConnectionConfig,
  loadSettings,
  loadWidgetSnapshot,
  saveWidgetSnapshot,
} from "./utils/storage"

export const RefreshMagpieWidgetIntent = AppIntentManager.register({
  name: "RefreshMagpieWidgetIntent",
  protocol: AppIntentProtocol.AppIntent,
  perform: async () => {
    const existing = loadWidgetSnapshot()
    if (existing) {
      saveWidgetSnapshot({ ...existing, isRefreshing: true })
      try {
        Widget.reloadAll()
      } catch {}
    }

    try {
      const settings = loadSettings()
      const conn = loadConnectionConfig()
      if (settings.demoMode) {
        const demo = buildDemoSnapshot("today")
        saveWidgetSnapshot({ ...buildWidgetPayload(demo, settings), isRefreshing: false })
      } else if (conn) {
        const snap = await fetchDashboardSnapshot(conn, { ...settings, period: "today" })
        saveWidgetSnapshot({ ...buildWidgetPayload(snap, settings), isRefreshing: false })
      } else if (existing) {
        saveWidgetSnapshot({ ...existing, isRefreshing: false })
      }
    } catch {
      const fallback = loadWidgetSnapshot()
      if (fallback) {
        saveWidgetSnapshot({ ...fallback, isRefreshing: false })
      }
    } finally {
      try {
        Widget.reloadAll()
      } catch {}
    }
  },
})
