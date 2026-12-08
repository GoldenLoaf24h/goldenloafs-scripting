import { AppIntentManager, AppIntentProtocol, Widget } from "scripting"
import { buildWidgetPayload, DashboardReader } from "./services/snapshot"
import { MagpieApiError } from "./services/magpie_client"
import { buildDemoSnapshot } from "./utils/demo"
import {
  clearWidgetSnapshot,
  isCurrentWidgetSource,
  loadConnectionConfig,
  loadSettings,
  saveWidgetSnapshot,
} from "./utils/storage"

let running = false

export const RefreshMagpieWidgetIntent = AppIntentManager.register({
  name: "RefreshMagpieWidgetIntent",
  protocol: AppIntentProtocol.AppIntent,
  perform: async () => {
    if (running) return
    running = true
    const settings = loadSettings()
    const conn = loadConnectionConfig()
    try {
      if (settings.demoMode) {
        saveWidgetSnapshot(buildWidgetPayload(buildDemoSnapshot("today"), settings))
      } else if (conn) {
        const snap = await new DashboardReader(conn).read("widget", settings, new AbortController().signal)
        if (isCurrentWidgetSource(conn, false) && !snap.partialErrors.length) {
          saveWidgetSnapshot(buildWidgetPayload(snap, settings))
        }
      }
    } catch (error) {
      if (error instanceof MagpieApiError && error.isAuthError && isCurrentWidgetSource(conn, false)) {
        clearWidgetSnapshot()
      }
    } finally {
      running = false
      try {
        Widget.reloadAll()
      } catch {}
    }
  },
})
