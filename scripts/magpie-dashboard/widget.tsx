import { Image, Script, Text, VStack, Widget } from "scripting"
import "./app_intents"
import { buildWidgetPayload, DashboardReader } from "./services/snapshot"
import { MagpieApiError } from "./services/magpie_client"
import { buildDemoSnapshot } from "./utils/demo"
import {
  clearWidgetSnapshot,
  isCurrentWidgetSource,
  loadConnectionConfig,
  loadSettings,
  loadWidgetSnapshot,
  saveWidgetSnapshot,
} from "./utils/storage"
import { WidgetRootView } from "./widgets/WidgetViews"
import { setIconRemoteConnection } from "./components/ProviderIcon"
import { localDateKey } from "./utils/format"
import { sortQuotaCards } from "./services/normalizers"

async function run() {
  try {
    const settings = loadSettings()
    const conn = loadConnectionConfig()
    setIconRemoteConnection(settings.demoMode ? null : conn)
    let payload = conn || settings.demoMode ? loadWidgetSnapshot() : null
    const intervalMinutes = Math.max(10, settings.widgetRefreshMinutes || 20)

    if (payload?.isDemo !== settings.demoMode) payload = null
    if (settings.demoMode) {
      payload = buildWidgetPayload(buildDemoSnapshot("today"), settings)
    } else if (conn) {
      const now = Date.now()
      const fetchedAtMs = payload?.fetchedAt ? Date.parse(payload.fetchedAt) : 0
      if (fetchedAtMs && localDateKey(new Date(fetchedAtMs)) !== localDateKey()) payload = null
      const staleThresholdMs = Math.min(4 * 60_000, intervalMinutes * 60_000)
      const isStale = !payload || !fetchedAtMs || now - fetchedAtMs >= staleThresholdMs

      if (isStale) {
        try {
          const fresh = await new DashboardReader(conn).read("widget", settings, new AbortController().signal)
          if (isCurrentWidgetSource(conn, false) && !fresh.partialErrors.length) {
            payload = buildWidgetPayload(fresh, settings)
            saveWidgetSnapshot(payload)
          }
        } catch (error) {
          if (error instanceof MagpieApiError && error.isAuthError && isCurrentWidgetSource(conn, false)) {
            payload = null
            clearWidgetSnapshot()
          }
        }
      }
    }

    if ((conn || settings.demoMode) && !isCurrentWidgetSource(conn, settings.demoMode)) payload = null
    if (payload) {
      const pins = new Set(settings.pinnedQuotaKeys)
      payload = {
        ...payload,
        currency: settings.currency,
        transparentStyle: settings.widgetTransparentStyle,
        privacyMask: settings.privacyMask,
        quotas: sortQuotaCards(payload.quotas.map((quota) => ({ ...quota, pinned: pins.has(quota.key) }))),
      }
    }

    Widget.present(
      payload ? (
        <WidgetRootView payload={payload} />
      ) : (
        <VStack
          spacing={6}
          frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
          widgetBackground={settings.widgetTransparentStyle === "clear" ? undefined : "systemGroupedBackground"}
        >
          <Image systemName={conn ? "clock.badge.exclamationmark" : "link"} font={18} foregroundStyle="secondaryLabel" />
          <Text font="caption" foregroundStyle="secondaryLabel" lineLimit={2}>
            {conn ? "暂无可用数据" : "请先连接 Magpie"}
          </Text>
        </VStack>
      ),
      {
        reloadPolicy: {
          policy: "after",
          date: new Date(Date.now() + intervalMinutes * 60_000),
        },
      }
    )
  } catch {
    Widget.present(<Text font="caption">小组件数据暂不可用</Text>)
  } finally {
    Script.exit()
  }
}

void run()
