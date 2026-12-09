import {
  AppEvents,
  Button,
  EmptyView,
  HStack,
  Image,
  List,
  Menu,
  Navigation,
  NavigationStack,
  Script,
  Section,
  Tab,
  TabView,
  Text,
  VStack,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CommonViewProps,
} from "scripting"
import type {
  DashboardSnapshot,
  MagpieGroupEntry,
  MagpieMcpServer,
  MagpieProviderEntry,
  MagpieSettings,
  MagpieStateOption,
  NormalizedAgentControl,
  NormalizedCooldownItem,
  NormalizedQuotaCard,
  NormalizedTraceItem,
  QuotaSortMode,
  RootTabIndex,
  RoutingSegmentId,
} from "../models/types"
import { MagpieApiError, MagpieRemoteClient } from "../services/magpie_client"
import { buildWidgetPayload, DashboardReader, refreshQuotasBatch, type DashboardScope } from "../services/snapshot"
import { buildDemoSnapshot } from "../utils/demo"
import { hapticError, hapticSelection, hapticSuccess, Motion, runWithSpring, setReducedMotion } from "../utils/motion"
import {
  clearConnectionConfig,
  clearOverviewCache,
  clearWidgetSnapshot,
  loadConnectionConfig,
  loadOverviewCache,
  loadSettings,
  requestWidgetReload,
  saveConnectionConfig,
  saveOverviewCache,
  saveSettings,
  saveWidgetSnapshot,
} from "../utils/storage"
import { adaptiveProminentButtonStyle, spendHeroGradient, supportsZoomTransition, SystemTint, Type } from "../utils/theme"
import {
  AnalyticsDetailView,
  CandidatePoolDetailView,
  ControlPortalView,
  HealthPortalView,
  LiveRoutingPortalView,
  McpServerDetailView,
  ProviderDetailView,
  QuotasPortalView,
  RoutingGroupDetailView,
  TraceDetailView,
  TraceStreamDetailView,
} from "./DetailViews"
import { HealthTab } from "./HealthTab"
import { OverviewTab } from "./OverviewTab"
import { DashboardSkeletonView, InlineBanner } from "./Primitives"
import { setIconRemoteConnection } from "./ProviderIcon"
import { QuotaDetailSheet } from "./QuotaDetailSheet"
import { QuotasTab } from "./QuotasTab"
import { RoutingTab } from "./RoutingTab"
import { SettingsSheet } from "./SettingsSheet"
import { HeroGlassCard, insetListRowProps } from "./Surface"

type Namespace = NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
type Notice = { ok: boolean; text: string; after?: () => void }
type SavedReading = { reader: DashboardReader; data?: DashboardSnapshot; error?: string }

type DetailRouteItem =
  | { kind: "quota"; key: string; source: string }
  | { kind: "analytics"; source: string }
  | { kind: "liveRouting"; source: string }
  | { kind: "quotasPortal"; source: string }
  | { kind: "controlPortal"; source: string }
  | { kind: "healthPortal"; source: string }
  | { kind: "group"; group: MagpieGroupEntry; source: string }
  | { kind: "provider"; provider: MagpieProviderEntry; source: string }
  | { kind: "mcp"; server: MagpieMcpServer; source: string }
  | { kind: "trace"; trace: NormalizedTraceItem; source: string }
  | { kind: "pool"; trace: NormalizedTraceItem; source: string }
  | { kind: "stream"; source: string }

const TAB_META = [
  { id: 0 as RootTabIndex, title: "总览", navTitle: "Magpie 看板", icon: "chart.bar.doc.horizontal.fill" },
  { id: 1 as RootTabIndex, title: "额度", navTitle: "订阅额度", icon: "gauge.with.dots.needle.67percent" },
  { id: 2 as RootTabIndex, title: "路由", navTitle: "路由与管控", icon: "point.3.connected.trianglepath.dotted" },
  { id: 3 as RootTabIndex, title: "体检", navTitle: "健康体检", icon: "heart.text.square.fill" },
] as const

export function DashboardRootView({
  isHomeScreen,
  zoomNamespace,
}: {
  isHomeScreen: boolean
  zoomNamespace?: Namespace
}) {
  const dismiss = Navigation.useDismiss()
  const [activeTab, setActiveTab] = useState<RootTabIndex>(0)
  const [routingSegment, setRoutingSegment] = useState<RoutingSegmentId>("trace")
  const [settings, setSettings] = useState(loadSettings)
  const [connection, setConnection] = useState(loadConnectionConfig)
  const [readings, setReadings] = useState<Record<string, SavedReading>>({})
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [routeStack, setRouteStack] = useState<DetailRouteItem[]>([])
  const pushRoute = (item: DetailRouteItem) => setRouteStack((prev) => [...prev.slice(0, 2), item])
  const topDetail = routeStack.length > 0 ? routeStack[routeStack.length - 1] : null
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({})

  const latest = useRef({ settings, connection })
  latest.current = { settings, connection }
  const activity = useRef({ foreground: true, selected: true })
  const refresh = useRef<(force?: boolean, replace?: boolean) => Promise<void>>(async () => {})
  const action = useRef<AbortController | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const alive = useRef(true)
  const lastWidgetSig = useRef("")

  const detailNeedsTrace =
    topDetail?.kind === "liveRouting" ||
    topDetail?.kind === "trace" ||
    topDetail?.kind === "pool" ||
    topDetail?.kind === "stream"

  const scope: DashboardScope = detailNeedsTrace
    ? "trace"
    : topDetail?.kind === "quotasPortal" ||
        (topDetail?.kind === "quota" && (activeTab === 1 || routeStack.some((r) => r.kind === "quotasPortal")))
      ? "quotas"
      : topDetail?.kind === "controlPortal" || topDetail?.kind === "provider" || topDetail?.kind === "group"
        ? "control"
        : topDetail?.kind === "healthPortal" || topDetail?.kind === "mcp"
          ? "health"
          : activeTab === 0
            ? "overview"
            : activeTab === 1
              ? "quotas"
              : activeTab === 2
                ? routingSegment
                : "health"

  const query = scope === "overview" || scope === "health" ? `${scope}:${settings.period}` : scope
  const reader = useMemo(() => (connection ? new DashboardReader(connection) : null), [connection])
  const demo = useMemo(
    () => (settings.demoMode ? buildDemoSnapshot(settings.period) : null),
    [settings.demoMode, settings.period]
  )

  const current = !demo && readings[query]?.reader === reader ? readings[query] : undefined
  const peeked = useMemo(
    () => (!demo && !current?.data && reader ? reader.peek(scope, settings) : undefined),
    [demo, current?.data, reader, scope, settings]
  )
  const lastOverview =
    scope === "overview" && !current?.error && !current?.data && !peeked
      ? Object.entries(readings).find(
          ([key, reading]) => key.startsWith("overview:") && reading.reader === reader && reading.data
        )?.[1].data
      : undefined
  const diskCachedOverview = useMemo(
    () =>
      !demo && scope === "overview" && connection && !current?.data && !peeked && !lastOverview
        ? loadOverviewCache(connection.baseUrl, settings.period) ?? undefined
        : undefined,
    [demo, scope, connection, current?.data, peeked, lastOverview, settings.period]
  )
  const data = demo ?? current?.data ?? peeked ?? lastOverview ?? diskCachedOverview

  const withPins = (snap?: DashboardSnapshot): DashboardSnapshot | undefined => {
    if (!snap || !snap.quotas.length || settings.pinnedQuotaKeys.length === 0) return snap
    const pins = new Set(settings.pinnedQuotaKeys)
    return {
      ...snap,
      quotas: snap.quotas.map((quota) => ({ ...quota, pinned: pins.has(quota.key) })),
    }
  }

  const snapshot = useMemo(() => withPins(data), [data, settings.pinnedQuotaKeys])

  // Instant 0ms SWR snapshots for all bidirectional Hero-Zoom portals opened from Overview
  const traceSnapshot = useMemo(() => {
    if (demo) return demo
    const cached = readings["trace"]?.reader === reader ? readings["trace"]?.data : undefined
    return cached ?? (reader ? reader.peek("trace", settings) : undefined) ?? snapshot
  }, [demo, readings, reader, settings, snapshot])

  const quotasSnapshot = useMemo(() => {
    if (demo) return demo
    const cached = readings["quotas"]?.reader === reader ? readings["quotas"]?.data : undefined
    return withPins(cached ?? (reader ? reader.peek("quotas", settings) : undefined) ?? data)
  }, [demo, readings, reader, settings, data])

  const controlSnapshot = useMemo(() => {
    if (demo) return demo
    const cached = readings["control"]?.reader === reader ? readings["control"]?.data : undefined
    return cached ?? (reader ? reader.peek("control", settings) : undefined) ?? snapshot
  }, [demo, readings, reader, settings, snapshot])

  const healthSnapshot = useMemo(() => {
    if (demo) return demo
    const hKey = `health:${settings.period}`
    const cached = readings[hKey]?.reader === reader ? readings[hKey]?.data : undefined
    return cached ?? (reader ? reader.peek("health", settings) : undefined) ?? snapshot
  }, [demo, readings, reader, settings, snapshot])

  // Side effects cleanly isolated in useEffect (never in render body)
  useEffect(() => {
    setReducedMotion(settings.reduceMotion)
  }, [settings.reduceMotion])

  useEffect(() => {
    setIconRemoteConnection(settings.demoMode ? null : connection)
  }, [settings.demoMode, connection])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      action.current?.abort()
      clearTimeout(noticeTimer.current)
    }
  }, [])

  const prefetchedKeys = useRef<Set<string>>(new Set())
  useEffect(() => {
    prefetchedKeys.current.clear()
  }, [reader, settings.period])

  // Staggered silent warm-prefetch of trace/control/health/heatmap (zero re-trigger storm)
  const overviewSettled = Boolean(current?.data && !current.data.detailsPending)
  useEffect(() => {
    if (!reader || settings.demoMode || scope !== "overview" || !overviewSettled) return
    const controller = new AbortController()
    const timers: Array<ReturnType<typeof setTimeout>> = []
    const plan: Array<{ targetScope: DashboardScope; key: string; delay: number }> = [
      { targetScope: "trace", key: "trace", delay: 60 },
      { targetScope: "control", key: "control", delay: 140 },
      { targetScope: "health", key: `health:${settings.period}`, delay: 240 },
      { targetScope: "heatmap", key: "heatmap", delay: 380 },
    ]
    for (const item of plan) {
      if (prefetchedKeys.current.has(item.key)) continue
      prefetchedKeys.current.add(item.key)
      const t = setTimeout(() => {
        if (controller.signal.aborted || !alive.current) return
        void reader
          .read(item.targetScope, latest.current.settings, controller.signal, false)
          .then((next) => {
            if (controller.signal.aborted || !alive.current) return
            if (item.targetScope === "heatmap") return
            setReadings((prev) => {
              if (prev[item.key]?.reader === reader && prev[item.key]?.data === next) return prev
              return { ...prev, [item.key]: { reader, data: next } }
            })
          })
          .catch(() => {
            prefetchedKeys.current.delete(item.key)
          })
      }, item.delay)
      timers.push(t)
    }
    return () => {
      for (const t of timers) clearTimeout(t)
      controller.abort()
    }
  }, [reader, settings.demoMode, settings.period, scope, overviewSettled])

  useEffect(() => {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let flight: { controller: AbortController; promise: Promise<void>; force: boolean } | undefined
    const canRead = () => live && activity.current.foreground && activity.current.selected
    const stop = () => {
      clearTimeout(timer)
      flight?.controller.abort()
      flight = undefined
    }

    function run(force = false, replace = false): Promise<void> {
      if (!canRead() || !reader || settings.demoMode) return Promise.resolve()
      if (flight && !replace && (!force || flight.force)) return flight.promise
      stop()
      const controller = new AbortController()
      const valid = () => canRead() && !controller.signal.aborted
      let hasActiveInFlightTrace = false

      const publish = (next: DashboardSnapshot, primary = false) => {
        if (!valid()) return
        if (scope === "trace") {
          hasActiveInFlightTrace = next.traces.some((t) => !t.done)
        }
        setReadings((previous) => {
          const prior = previous[query]
          if (prior?.reader === reader && prior.data === next) return previous
          if (primary && prior?.reader === reader && prior.data) return previous
          return { ...previous, [query]: { reader, data: next } }
        })
        if (!primary && scope === "overview" && latest.current.connection) {
          saveOverviewCache(latest.current.connection.baseUrl, next)
          if (next.period === "today") {
            const payload = buildWidgetPayload(next, latest.current.settings)
            saveWidgetSnapshot(payload)
            const lastBar = payload.todaySeries[payload.todaySeries.length - 1]
            const sig = `${payload.todayCalls}:${payload.todayTotalTokens ?? 0}:${payload.todayCostUsd.toFixed(4)}:${lastBar?.label ?? ""}:${lastBar?.calls ?? 0}`
            if (lastWidgetSig.current !== sig) {
              lastWidgetSig.current = sig
              requestWidgetReload(800)
            }
          }
        }
      }

      const promise = reader
        .read(scope, latest.current.settings, controller.signal, force, (next) => publish(next, true))
        .then((next) => publish(next))
        .catch((error: unknown) => {
          if (!valid()) return
          const auth = error instanceof MagpieApiError && error.isAuthError
          if (auth) {
            clearWidgetSnapshot()
            requestWidgetReload()
          }
          setReadings((previous) => ({
            ...(auth ? {} : previous),
            [query]: {
              reader,
              data: !auth && previous[query]?.reader === reader ? previous[query].data : undefined,
              error: error instanceof Error && error.message ? error.message : "暂时无法读取远程数据",
            },
          }))
        })
        .finally(() => {
          if (flight?.controller !== controller) return
          flight = undefined
          if (canRead() && (scope === "trace" || settings.autoPollSeconds > 0)) {
            const delayMs =
              scope === "trace"
                ? hasActiveInFlightTrace
                  ? 2000
                  : 3500
                : settings.autoPollSeconds * 1000
            timer = setTimeout(() => void run(), delayMs)
          }
        })
      flight = { controller, promise, force }
      return promise
    }

    refresh.current = run
    const phaseChanged = (phase: string) => {
      activity.current.foreground = phase === "active"
      if (canRead()) void run()
      else stop()
    }
    AppEvents.scenePhase.addListener(phaseChanged)
    const offHome =
      isHomeScreen && typeof Script.onHomeTabEvent === "function"
        ? Script.onHomeTabEvent((event) => {
            if (event === "reselected") return
            activity.current.selected = event === "selected"
            if (canRead()) void run()
            else stop()
          })
        : undefined
    void run()
    return () => {
      live = false
      stop()
      AppEvents.scenePhase.removeListener(phaseChanged)
      offHome?.()
    }
  }, [reader, scope, query, isHomeScreen, settings.demoMode, settings.autoPollSeconds])

  function showNotice(ok: boolean, text: string) {
    clearTimeout(noticeTimer.current)
    runWithSpring(() => setNotice({ ok, text }), Motion.disclosure())
    noticeTimer.current = setTimeout(() => runWithSpring(() => setNotice(null), Motion.disclosure()), 3200)
  }

  function updateSettings(next: MagpieSettings) {
    const previous = latest.current.settings
    latest.current.settings = next
    setSettings(next)
    if (!saveSettings(next)) showNotice(false, "设置仅在本次运行生效。")
    if (previous.demoMode !== next.demoMode) {
      action.current?.abort()
      setRouteStack([])
      setReadings({})
      clearWidgetSnapshot()
    }
    if (
      previous.demoMode !== next.demoMode ||
      previous.privacyMask !== next.privacyMask ||
      previous.currency !== next.currency ||
      previous.pinnedQuotaKeys !== next.pinnedQuotaKeys ||
      previous.widgetTransparentStyle !== next.widgetTransparentStyle ||
      previous.widgetRefreshMinutes !== next.widgetRefreshMinutes
    ) {
      requestWidgetReload()
    }
  }

  function changeQuotaSort(quotaSortMode: QuotaSortMode) {
    updateSettings({ ...latest.current.settings, quotaSortMode })
  }

  function changeConnection(config: typeof connection) {
    action.current?.abort()
    latest.current.connection = config
    setConnection(config)
    setRouteStack([])
    setReadings({})
    setTestResults({})
    clearOverviewCache()
    clearWidgetSnapshot()
    requestWidgetReload()
    return true
  }

  async function request(
    key: string,
    perform: (client: MagpieRemoteClient, signal: AbortSignal) => Promise<Notice>,
    sync = true
  ) {
    const origin = latest.current.connection
    if (action.current || !origin || latest.current.settings.demoMode) return false
    const controller = new AbortController()
    action.current = controller
    setBusy(key)
    const valid = () => alive.current && !controller.signal.aborted && latest.current.connection === origin
    try {
      const result = await perform(new MagpieRemoteClient(origin, controller.signal), controller.signal)
      if (!valid()) return false
      result.after?.()
      if (result.ok) hapticSuccess()
      else hapticError()
      showNotice(result.ok, result.text)
      if (sync) {
        reader?.invalidate()
        await refresh.current(true, true)
        requestWidgetReload()
      }
      return result.ok
    } catch (error) {
      if (valid()) {
        hapticError()
        showNotice(false, error instanceof MagpieApiError ? error.message : "操作未确认，请刷新后再试。")
        if (error instanceof MagpieApiError && error.isAuthError) await refresh.current(true)
      }
      return false
    } finally {
      if (action.current === controller) {
        action.current = null
        if (alive.current) setBusy(null)
      }
    }
  }

  async function toggleGateway(pause: boolean) {
    const targetSnap = controlSnapshot ?? snapshot
    if (!targetSnap?.gatewayMine || targetSnap.isDemo || busy || current?.error) return
    const origin = latest.current.connection
    const confirmed = await Dialog.confirm({
      title: pause ? "暂停网关转发？" : "恢复网关转发？",
      message: "此操作会影响通过该网关转发的所有 Agent。",
      cancelLabel: "取消",
      confirmLabel: pause ? "暂停" : "恢复",
    })
    if (!confirmed || !alive.current || origin !== latest.current.connection) return
    await request("gateway-pause", async (client) => {
      await client.setGatewayPaused(pause)
      return { ok: true, text: pause ? "已暂停网关转发" : "已恢复网关转发" }
    })
  }

  function liftCooldown(item: NormalizedCooldownItem) {
    void request(`unrest:${item.key}`, async (client) => {
      await client.unrestCooldown(item.key)
      return { ok: true, text: "已解除该通道冷却" }
    })
  }

  function switchAgentModel(agent: NormalizedAgentControl, option: MagpieStateOption) {
    return request(`agent:${agent.id}`, async (client) => {
      if (agent.wired) await client.setAgentField(agent.id, agent.primaryFieldKey, option.value)
      else await client.stageAgentField(agent.id, agent.primaryFieldKey, option.value)
      return { ok: true, text: agent.wired ? "模型配置已更新" : "已暂存模型配置" }
    })
  }

  function rescanAgents() {
    void request("rescan-agents", async (client) => {
      await client.rescanAgents()
      return { ok: true, text: "已重新扫描 Agent" }
    })
  }

  function testProvider(id: string, model?: string) {
    void request(
      `test:${id}`,
      async (client) => {
        const outcome = (await client.testProvider(id, model)) as { ok?: boolean; success?: boolean } | null
        const ok = outcome?.ok === true || outcome?.success === true
        const message = ok
          ? "连通正常"
          : outcome?.ok === false || outcome?.success === false
            ? "测活失败"
            : "已提交测活请求"
        return {
          ok: outcome?.ok !== false && outcome?.success !== false,
          text: message,
          after: () => setTestResults((prev) => ({ ...prev, [id]: { ok, message } })),
        }
      },
      false
    )
  }

  function pinQuota(key: string) {
    const previous = latest.current.settings
    const pins = previous.pinnedQuotaKeys
    updateSettings({
      ...previous,
      pinnedQuotaKeys: pins.includes(key) ? pins.filter((item) => item !== key) : [key, ...pins],
    })
  }

  function refreshQuotas(items: NormalizedQuotaCard[], key: string) {
    return request(key, async (client, signal) => {
      const { succeeded, failed } = await refreshQuotasBatch(client, items, 3, signal)
      return { ok: succeeded > 0 && failed === 0, text: `已同步 ${succeeded}/${succeeded + failed} 个账号额度` }
    })
  }

  const zoom = settings.reduceMotion || !supportsZoomTransition() ? undefined : zoomNamespace
  const zoomTransition = (source: string) =>
    zoom && source ? ({ type: "zoom", namespace: zoom, sourceID: source } as const) : undefined

  const activeBusy = busy ?? (current?.error ? "stale" : null)

  function renderRouteAt(depth: number, inSheet = false) {
    const item = routeStack[depth]
    if (!item) return <EmptyView />
    const childSheet = depth < 2 ? makeChildSheet(depth + 1) : undefined
    const closeSelf = inSheet
      ? () => setRouteStack((prev) => (prev.length > depth ? prev.slice(0, depth) : prev))
      : undefined
    const navTransition = inSheet ? undefined : zoomTransition(item.source)

    if (item.kind === "quota") {
      const selectedQuota = (quotasSnapshot ?? snapshot)?.quotas.find((q) => q.key === item.key)
      if (!selectedQuota) {
        const empty = <Text padding={20}>暂无额度详情</Text>
        return closeSelf ? (
          <NavigationStack>
            <VStack toolbar={{ topBarTrailing: <Button title="完成" action={closeSelf} /> }}>{empty}</VStack>
          </NavigationStack>
        ) : (
          empty
        )
      }
      return (
        <QuotaDetailSheet
          embedded={!inSheet}
          onDismiss={closeSelf}
          navigationTransition={navTransition}
          quota={selectedQuota}
          history={(quotasSnapshot ?? snapshot)?.quotaHistory ?? []}
          settings={settings}
          refreshing={busy === `quota:${selectedQuota.key}`}
          readOnly={Boolean(busy) || Boolean(demo) || Boolean(current?.error)}
          onRefreshSingle={(quota) => void refreshQuotas([quota], `quota:${quota.key}`)}
          onTogglePin={pinQuota}
        />
      )
    }

    if (item.kind === "analytics" && snapshot) {
      return (
        <AnalyticsDetailView
          snapshot={snapshot}
          settings={settings}
          navigationTransition={navTransition}
        />
      )
    }

    if (item.kind === "liveRouting" && traceSnapshot) {
      return (
        <LiveRoutingPortalView
          snapshot={traceSnapshot}
          settings={settings}
          zoomNamespace={zoom}
          navigationTransition={navTransition}
          childSheet={childSheet}
          onOpenTraceDetail={(t, src) => pushRoute({ kind: "trace", trace: t, source: src ?? `portal-trace:${t.id}` })}
          onOpenTraceStream={(src) => pushRoute({ kind: "stream", source: src ?? "portal-stream" })}
        />
      )
    }

    if (item.kind === "quotasPortal" && quotasSnapshot) {
      return (
        <QuotasPortalView
          snapshot={quotasSnapshot}
          settings={settings}
          busyAction={activeBusy}
          zoomNamespace={zoom}
          navigationTransition={navTransition}
          childSheet={childSheet}
          onChangeSortMode={changeQuotaSort}
          onOpenQuota={(quota, source) => pushRoute({ kind: "quota", key: quota.key, source })}
          onTogglePin={pinQuota}
          onRefreshSingleQuota={(quota) => void refreshQuotas([quota], `quota:${quota.key}`)}
          onRefreshAllQuotas={() => void refreshQuotas(quotasSnapshot.quotas.slice(0, 8), "refresh-all-quotas")}
        />
      )
    }

    if (item.kind === "controlPortal" && controlSnapshot) {
      return (
        <ControlPortalView
          snapshot={controlSnapshot}
          settings={settings}
          zoomNamespace={zoom}
          busyAction={activeBusy}
          providerTestStatus={testResults}
          navigationTransition={navTransition}
          childSheet={childSheet}
          onOpenGroupDetail={(group, source) => pushRoute({ kind: "group", group, source })}
          onOpenProviderDetail={(provider, source) => pushRoute({ kind: "provider", provider, source })}
          onToggleGatewayPause={toggleGateway}
          onLiftCooldown={liftCooldown}
          onSwitchAgentModel={switchAgentModel}
          onRescanAgents={rescanAgents}
          onTestProvider={testProvider}
        />
      )
    }

    if (item.kind === "healthPortal" && healthSnapshot) {
      return (
        <HealthPortalView
          snapshot={healthSnapshot}
          zoomNamespace={zoom}
          navigationTransition={navTransition}
          childSheet={childSheet}
          onOpenMcpDetail={(server, source) => pushRoute({ kind: "mcp", server, source })}
        />
      )
    }

    if (item.kind === "provider" && controlSnapshot) {
      return (
        <ProviderDetailView
          provider={controlSnapshot.providers.find((p) => p.id === item.provider.id) ?? item.provider}
          snapshot={controlSnapshot}
          busyAction={activeBusy}
          testResult={testResults[item.provider.id]}
          navigationTransition={navTransition}
          onDismiss={closeSelf}
          onTestProvider={testProvider}
        />
      )
    }

    if (item.kind === "group" && (controlSnapshot ?? snapshot)) {
      return (
        <RoutingGroupDetailView
          group={item.group}
          iconMap={(controlSnapshot ?? snapshot)!.iconMap}
          navigationTransition={navTransition}
          onDismiss={closeSelf}
        />
      )
    }

    if (item.kind === "mcp") {
      return (
        <McpServerDetailView
          server={item.server}
          navigationTransition={navTransition}
          onDismiss={closeSelf}
        />
      )
    }

    if (item.kind === "trace" && traceSnapshot) {
      return (
        <TraceDetailView
          trace={traceSnapshot.traces.find((t) => t.id === item.trace.id) ?? item.trace}
          snapshot={traceSnapshot}
          settings={settings}
          navigationTransition={navTransition}
          onDismiss={closeSelf}
        />
      )
    }

    if (item.kind === "pool" && traceSnapshot) {
      return (
        <CandidatePoolDetailView
          trace={traceSnapshot.traces.find((t) => t.id === item.trace.id) ?? item.trace}
          snapshot={traceSnapshot}
          navigationTransition={navTransition}
          onDismiss={closeSelf}
        />
      )
    }

    if (item.kind === "stream" && traceSnapshot) {
      return (
        <TraceStreamDetailView
          snapshot={traceSnapshot}
          settings={settings}
          zoomNamespace={zoom}
          navigationTransition={navTransition}
          childSheet={childSheet}
          onDismiss={closeSelf}
          onSelectTrace={(t, src) => pushRoute({ kind: "trace", trace: t, source: src ?? `stream-item:${t.id}` })}
        />
      )
    }

    return <Text padding={20}>暂无详情数据</Text>
  }

  function makeChildSheet(depth: number) {
    return {
      isPresented: routeStack.length > depth,
      onChanged: (presented: boolean) => {
        if (!presented) {
          setRouteStack((prev) => (prev.length > depth ? prev.slice(0, depth) : prev))
        }
      },
      content: routeStack[depth] ? renderRouteAt(depth, true) : <EmptyView />,
    }
  }

  const hasStatus = Boolean(notice || current?.error || snapshot?.partialErrors.length || !snapshot)
  const statusRows = hasStatus ? (
    <Section>
      {notice ? (
        <HStack spacing={8} transition={Motion.bannerTransition()}>
          <Image
            systemName={notice.ok ? "checkmark.circle.fill" : "exclamationmark.circle.fill"}
            foregroundStyle={notice.ok ? SystemTint.good : SystemTint.warn}
          />
          <Text font={Type.caption} foregroundStyle="secondaryLabel">
            {notice.text}
          </Text>
        </HStack>
      ) : null}
      {current?.error ? (
        <InlineBanner
          icon="wifi.exclamationmark"
          title={snapshot ? "同步失败 · 保留上次记录" : "未能连接 Magpie"}
          message={current.error}
          tone="coral"
          actionLabel="重试"
          onAction={() => void refresh.current(true)}
        />
      ) : null}
      {snapshot?.partialErrors.length ? (
        <InlineBanner
          icon="clock.badge.exclamationmark"
          title="部分数据暂不可用"
          message={snapshot.partialErrors.join("；")}
          tone="amber"
        />
      ) : null}
      {!connection && !demo ? (
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={spendHeroGradient(false, false)} padding={20} spacing={12}>
            <Image systemName="antenna.radiowaves.left.and.right" font={26} foregroundStyle={SystemTint.accent} />
            <Text font="headline">连接你的 Magpie 控制台</Text>
            <Text font={Type.subhead} foregroundStyle="secondaryLabel" lineSpacing={3}>
              粘贴带密钥的远程控制台链接，实时查看路由省钱战报、多账号额度雷达、请求轨迹与上下文健康。
            </Text>
            <HStack spacing={10} padding={{ top: 4 }}>
              <Button title="连接控制台" buttonStyle={adaptiveProminentButtonStyle()} action={() => setSettingsOpen(true)} />
              <Button
                title="体验演示"
                buttonStyle="bordered"
                action={() => updateSettings({ ...latest.current.settings, demoMode: true })}
              />
            </HStack>
          </HeroGlassCard>
        </VStack>
      ) : !snapshot && !current?.error ? (
        <VStack {...insetListRowProps()}>
          <DashboardSkeletonView />
        </VStack>
      ) : null}
    </Section>
  ) : null

  const settingsSheetConfig = {
    isPresented: settingsOpen,
    onChanged: setSettingsOpen,
    content: settingsOpen ? (
      <SettingsSheet
        settings={settings}
        connection={connection}
        onSaveConnection={(config) => saveConnectionConfig(config) && changeConnection(config)}
        onClearConnection={() => clearConnectionConfig() && changeConnection(null)}
        onUpdateSettings={updateSettings}
        onDismiss={() => setSettingsOpen(false)}
      />
    ) : (
      <EmptyView />
    ),
  }

  function renderTabBody(tabId: RootTabIndex) {
    if (!snapshot) return null
    if (tabId === 0) {
      return (
        <OverviewTab
          snapshot={snapshot}
          settings={settings}
          zoomNamespace={zoom}
          onChangePeriod={(period) => updateSettings({ ...latest.current.settings, period })}
          onChangeQuotaSort={changeQuotaSort}
          onOpenQuotasPortal={(source) => pushRoute({ kind: "quotasPortal", source })}
          onOpenQuotaDetail={(quota, source) => pushRoute({ kind: "quota", key: quota.key, source })}
          onOpenAnalyticsDetail={(source) => pushRoute({ kind: "analytics", source })}
          onOpenLiveRoutingPortal={(source) => pushRoute({ kind: "liveRouting", source })}
          onOpenControlPortal={(source) => pushRoute({ kind: "controlPortal", source })}
          onOpenHealthPortal={(source) => pushRoute({ kind: "healthPortal", source })}
        />
      )
    }
    if (tabId === 1) {
      return (
        <QuotasTab
          snapshot={snapshot}
          settings={settings}
          namespace={zoom}
          busyAction={activeBusy}
          onChangeSortMode={changeQuotaSort}
          onOpenQuota={(quota, source) => pushRoute({ kind: "quota", key: quota.key, source })}
          onTogglePin={pinQuota}
          onRefreshSingleQuota={(quota) => void refreshQuotas([quota], `quota:${quota.key}`)}
          onRefreshAllQuotas={() => void refreshQuotas(snapshot.quotas.slice(0, 8), "refresh-all-quotas")}
        />
      )
    }
    if (tabId === 2) {
      return (
        <RoutingTab
          snapshot={snapshot}
          settings={settings}
          segment={routingSegment}
          zoomNamespace={zoom}
          busyAction={activeBusy}
          providerTestStatus={testResults}
          onChangeSegment={setRoutingSegment}
          onOpenGroupDetail={(group, source) => pushRoute({ kind: "group", group, source })}
          onOpenProviderDetail={(provider, source) => pushRoute({ kind: "provider", provider, source })}
          onOpenTraceDetail={(trace, source) => pushRoute({ kind: "trace", trace, source })}
          onOpenCandidatePool={(trace, source) => pushRoute({ kind: "pool", trace, source })}
          onOpenTraceStream={(source) => pushRoute({ kind: "stream", source })}
          onToggleGatewayPause={toggleGateway}
          onLiftCooldown={liftCooldown}
          onSwitchAgentModel={switchAgentModel}
          onRescanAgents={rescanAgents}
          onTestProvider={testProvider}
        />
      )
    }
    return (
      <HealthTab
        snapshot={snapshot}
        zoomNamespace={zoom}
        onOpenMcpDetail={(server, source) => pushRoute({ kind: "mcp", server, source })}
      />
    )
  }

  function renderTabList(tabId: RootTabIndex) {
    const meta = TAB_META[tabId]
    return (
      <List
        listStyle="insetGroup"
        listRowSpacing={10}
        navigationTitle={meta.navTitle}
        navigationBarTitleDisplayMode="inline"
        refreshable={() => refresh.current(true)}
        navigationDestination={{
          isPresented: activeTab === tabId && routeStack.length > 0,
          onChanged: (presented: boolean) => {
            if (!presented && activeTab === tabId) {
              setRouteStack([])
            }
          },
          content: activeTab === tabId && routeStack[0] ? renderRouteAt(0) : <EmptyView />,
        }}
        toolbar={{
          topBarLeading: isHomeScreen ? (
            <Menu title={meta.title} systemImage={meta.icon}>
              {TAB_META.map((item) => (
                <Button
                  key={item.id}
                  title={item.title}
                  systemImage={item.icon}
                  action={() => {
                    hapticSelection()
                    setRouteStack([])
                    setActiveTab(item.id)
                  }}
                />
              ))}
            </Menu>
          ) : (
            <Button title="关闭" systemImage="xmark" action={dismiss} />
          ),
          topBarTrailing: (
            <HStack spacing={10}>
              <Button
                title="刷新"
                systemImage="arrow.clockwise"
                action={() => void refresh.current(true)}
                disabled={!connection || settings.demoMode}
              />
              <Button title="设置" systemImage="gearshape" action={() => setSettingsOpen(true)} />
            </HStack>
          ),
        }}
      >
        {statusRows}
        {activeTab === tabId ? renderTabBody(tabId) : null}
      </List>
    )
  }

  if (isHomeScreen) {
    return (
      <VStack spacing={0} tint={SystemTint.accent} sheet={settingsSheetConfig}>
        {renderTabList(activeTab)}
      </VStack>
    )
  }

  return (
    <TabView
      tabIndex={activeTab}
      onTabIndexChanged={(idx: number) => {
        hapticSelection()
        setRouteStack([])
        setActiveTab(idx as RootTabIndex)
      }}
      tint={SystemTint.accent}
      sheet={settingsSheetConfig}
    >
      {TAB_META.map((item) => (
        <Tab key={item.id} title={item.title} systemImage={item.icon} value={item.id}>
          <NavigationStack>{renderTabList(item.id)}</NavigationStack>
        </Tab>
      ))}
    </TabView>
  )
}
