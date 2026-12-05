import {
  Button,
  Capsule,
  HStack,
  Image,
  Navigation,
  NavigationStack,
  ScrollView,
  Spacer,
  Tab,
  TabView,
  Text,
  useEffect,
  useObservable,
  useRef,
  useState,
  VStack,
  Widget,
} from "scripting"
import type {
  DashboardSnapshot,
  InsightsSegmentId,
  MagpieConnectionConfig,
  MagpieSettings,
  MagpieStateOption,
  NormalizedAgentControl,
  NormalizedCooldownItem,
  NormalizedQuotaCard,
  RootTabId,
  UsagePeriod,
} from "../models/types"
import { MagpieRemoteClient } from "../services/magpie_client"
import { sortQuotaCards } from "../services/normalizers"
import { buildWidgetPayload, fetchDashboardSnapshot } from "../services/snapshot"
import { buildDemoSnapshot } from "../utils/demo"
import { hapticError, hapticLight, hapticSuccess, Motion, runWithSpring } from "../utils/motion"
import {
  clearConnectionConfig,
  loadConnectionConfig,
  loadSettings,
  loadWidgetSnapshot,
  saveConnectionConfig,
  saveSettings,
  saveWidgetSnapshot,
} from "../utils/storage"
import {
  adaptiveProminentButtonStyle,
  adaptiveSecondaryButtonStyle,
  getTheme,
  Space,
  Type,
} from "../utils/theme"
import { GlassCard } from "./GlassSurface"
import { InsightsTab } from "./InsightsTab"
import { OverviewTab } from "./OverviewTab"
import { QuotasTab } from "./QuotasTab"
import { SettingsSheet } from "./SettingsSheet"
import { InlineBanner, QuietEmptyState, SkeletonCard } from "./States"

export function DashboardRootView() {
  const dismiss = Navigation.useDismiss()
  const activeTab = useObservable<RootTabId>("overview")

  const [settings, setSettings] = useState<MagpieSettings>(() => loadSettings())
  const [connection, setConnection] = useState<MagpieConnectionConfig | null>(() =>
    loadConnectionConfig()
  )
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(() => {
    const initialSettings = loadSettings()
    const initialConn = loadConnectionConfig()
    if (initialSettings.demoMode) return buildDemoSnapshot(initialSettings.period)
    if (!initialConn) return null
    return null
  })
  const [loading, setLoading] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [insightsSegment, setInsightsSegment] = useState<InsightsSegmentId>("trace")
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false)
  const [providerTestStatus, setProviderTestStatus] = useState<
    Record<string, { ok: boolean; message: string }>
  >({})

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const theme = getTheme(settings.palette)

  const showToast = (ok: boolean, text: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    runWithSpring(() => setToast({ ok, text }), Motion.tactileTap())
    toastTimerRef.current = setTimeout(() => {
      runWithSpring(() => setToast(null), Motion.tactileTap())
    }, 3200)
  }

  const syncWidget = (snap: DashboardSnapshot, cfg: MagpieSettings) => {
    try {
      const existing = loadWidgetSnapshot()
      saveWidgetSnapshot(buildWidgetPayload(snap, cfg, existing))
      Widget.reloadAll()
    } catch {}
  }

  const loadSnapshot = async (
    nextSettings: MagpieSettings = settings,
    nextConn: MagpieConnectionConfig | null = connection,
    silent = false
  ) => {
    if (!silent) setLoading(true)
    setErrorMsg(null)
    try {
      if (nextSettings.demoMode) {
        const demo = buildDemoSnapshot(nextSettings.period)
        setSnapshot(demo)
        syncWidget(demo, nextSettings)
        return
      }
      if (!nextConn) {
        setSnapshot(null)
        return
      }
      const snap = await fetchDashboardSnapshot(nextConn, nextSettings)
      setSnapshot(snap)
      syncWidget(snap, nextSettings)
      if (snap.partialErrors.length > 0 && !silent) {
        showToast(false, `部分模块同步受限：${snap.partialErrors[0]}`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "远程同步失败"
      setErrorMsg(msg)
      if (!silent) hapticError()
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    void loadSnapshot(settings, connection, false)
  }, [connection?.baseUrl, connection?.webKey, settings.demoMode, settings.period])

  useEffect(() => {
    if (!settings.autoPollSeconds || settings.autoPollSeconds <= 0) return
    if (settings.demoMode || !connection) return
    const timer = setInterval(() => {
      void loadSnapshot(settings, connection, true)
    }, settings.autoPollSeconds * 1000)
    return () => clearInterval(timer)
  }, [settings.autoPollSeconds, settings.demoMode, settings.period, connection?.baseUrl, connection?.webKey])

  const updateSettings = (next: MagpieSettings) => {
    setSettings(next)
    saveSettings(next)
    if (snapshot) syncWidget(snapshot, next)
  }

  const handleChangePeriod = (period: UsagePeriod) => {
    updateSettings({ ...settings, period })
  }

  const handleTogglePin = (quotaKey: string) => {
    const exists = settings.pinnedQuotaKeys.includes(quotaKey)
    const pinnedQuotaKeys = exists
      ? settings.pinnedQuotaKeys.filter((k) => k !== quotaKey)
      : [quotaKey, ...settings.pinnedQuotaKeys]
    const nextSettings = { ...settings, pinnedQuotaKeys }
    updateSettings(nextSettings)
    if (snapshot) {
      const updated: DashboardSnapshot = {
        ...snapshot,
        quotas: sortQuotaCards(
          snapshot.quotas.map((q) => ({ ...q, pinned: pinnedQuotaKeys.includes(q.key) }))
        ),
      }
      setSnapshot(updated)
      syncWidget(updated, nextSettings)
    }
    showToast(true, exists ? "已取消置顶" : "已置顶，将优先展示在桌面小组件")
  }

  const requireLiveClient = (): MagpieRemoteClient | null => {
    if (settings.demoMode) {
      showToast(true, "演示模式下仅模拟状态，连接真实 Magpie 后可远程下发。")
      return null
    }
    if (!connection) {
      setSettingsOpen(true)
      return null
    }
    return new MagpieRemoteClient(connection)
  }

  const handleToggleGatewayPause = async (pause: boolean) => {
    const confirmed = await Dialog.confirm({
      title: pause ? "暂停远程网关？" : "恢复远程网关？",
      message: pause
        ? "暂停后，所有接入 Magpie 的 Agent 将暂时停止通过网关转发。"
        : "恢复后，所有已接入的 Agent 将重新通过 Magpie 统一路由。",
      cancelLabel: "取消",
      confirmLabel: pause ? "暂停网关" : "立即恢复",
    })
    if (!confirmed) return

    if (settings.demoMode && snapshot) {
      setSnapshot({ ...snapshot, gatewayPaused: pause })
      hapticSuccess()
      showToast(true, pause ? "演示态：已模拟暂停网关" : "演示态：已模拟恢复网关")
      return
    }
    const client = requireLiveClient()
    if (!client) return

    setBusyAction("gateway-pause")
    try {
      const res = await client.setGatewayPaused(pause)
      if (res?.error) {
        hapticError()
        showToast(false, res.error)
      } else {
        hapticSuccess()
        showToast(true, pause ? "已远程暂停网关转发" : "网关已恢复在线")
        await loadSnapshot(settings, connection, true)
      }
    } catch (err) {
      hapticError()
      showToast(false, err instanceof Error ? err.message : "操作失败")
    } finally {
      setBusyAction(null)
    }
  }

  const handleRefreshSingleQuota = async (quota: NormalizedQuotaCard) => {
    const client = requireLiveClient()
    if (!client) return
    setBusyAction(`quota:${quota.key}`)
    try {
      await client.refreshQuota(quota.provider, quota.user || undefined)
      hapticSuccess()
      showToast(true, `${quota.name} 额度已刷新`)
      await loadSnapshot(settings, connection, true)
    } catch (err) {
      hapticError()
      showToast(false, err instanceof Error ? err.message : "额度刷新失败")
    } finally {
      setBusyAction(null)
    }
  }

  const handleRefreshAllQuotas = async () => {
    if (settings.demoMode) {
      await loadSnapshot(settings, connection, false)
      hapticSuccess()
      showToast(true, "已刷新演示数据")
      return
    }
    const client = requireLiveClient()
    if (!client || !snapshot) return
    setBusyAction("refresh-all-quotas")
    try {
      const targets = snapshot.quotas.slice(0, 8)
      await Promise.allSettled(
        targets.map((q) => client.refreshQuota(q.provider, q.user || undefined))
      )
      hapticSuccess()
      showToast(true, "已完成主力订阅额度同步")
      await loadSnapshot(settings, connection, true)
    } catch (err) {
      hapticError()
      showToast(false, err instanceof Error ? err.message : "批量刷新失败")
    } finally {
      setBusyAction(null)
    }
  }

  const handleLiftCooldown = async (item: NormalizedCooldownItem) => {
    if (settings.demoMode && snapshot) {
      setSnapshot({
        ...snapshot,
        cooldowns: snapshot.cooldowns.filter((c) => c.key !== item.key),
      })
      hapticSuccess()
      showToast(true, "演示态：已解除冷却")
      return
    }
    const client = requireLiveClient()
    if (!client) return
    setBusyAction(`unrest:${item.key}`)
    try {
      await client.unrestCooldown(item.key)
      hapticSuccess()
      showToast(true, `${item.providerName} 已提前放行`)
      await loadSnapshot(settings, connection, true)
    } catch (err) {
      hapticError()
      showToast(false, err instanceof Error ? err.message : "解除冷却失败")
    } finally {
      setBusyAction(null)
    }
  }

  const handleSwitchAgentModel = async (
    agent: NormalizedAgentControl,
    option: MagpieStateOption
  ): Promise<boolean> => {
    if (settings.demoMode && snapshot) {
      setSnapshot({
        ...snapshot,
        agents: snapshot.agents.map((a) =>
          a.id === agent.id
            ? {
                ...a,
                currentModelValue: option.value,
                currentModelLabel: option.label || option.value,
              }
            : a
        ),
      })
      hapticSuccess()
      showToast(true, `演示态：${agent.name} 已切至 ${option.label || option.value}`)
      return true
    }
    const client = requireLiveClient()
    if (!client) return false
    setBusyAction(`agent:${agent.id}`)
    try {
      try {
        await client.setAgentField(agent.id, agent.primaryFieldKey, option.value)
      } catch {
        await client.stageAgentField(agent.id, agent.primaryFieldKey, option.value)
      }
      hapticSuccess()
      showToast(true, `${agent.name} 已切换至 ${option.label || option.value}`)
      await loadSnapshot(settings, connection, true)
      return true
    } catch (err) {
      hapticError()
      showToast(false, err instanceof Error ? err.message : "切换模型失败")
      return false
    } finally {
      setBusyAction(null)
    }
  }

  const handleRescanAgents = async () => {
    const client = requireLiveClient()
    if (!client) return
    setBusyAction("rescan-agents")
    try {
      await client.rescanAgents()
      hapticSuccess()
      showToast(true, "已重新扫描电脑端 Agent 状态")
      await loadSnapshot(settings, connection, true)
    } catch (err) {
      hapticError()
      showToast(false, err instanceof Error ? err.message : "扫描失败")
    } finally {
      setBusyAction(null)
    }
  }

  const handleTestProvider = async (providerId: string, model?: string) => {
    const client = requireLiveClient()
    if (!client) return
    setBusyAction(`test:${providerId}`)
    const started = Date.now()
    try {
      await client.testProvider(providerId, model)
      const ms = Date.now() - started
      hapticSuccess()
      setProviderTestStatus((prev) => ({
        ...prev,
        [providerId]: { ok: true, message: `连通正常 · ${ms}ms` },
      }))
    } catch (err) {
      hapticError()
      setProviderTestStatus((prev) => ({
        ...prev,
        [providerId]: {
          ok: false,
          message: err instanceof Error ? err.message.slice(0, 40) : "测活未通过",
        },
      }))
    } finally {
      setBusyAction(null)
    }
  }

  const renderOnboarding = () => (
    <GlassCard paletteId={settings.palette} padding={22} alignment="center" spacing={16}>
      <Image
        systemName="waveform.path.ecg.rectangle.fill"
        font={42}
        foregroundStyle={theme.accent}
      />
      <VStack alignment="center" spacing={6}>
        <Text font={20} fontWeight="bold" foregroundStyle={theme.inkPrimary}>
          欢迎使用 Magpie 看板
        </Text>
        <Text
          font={Type.body}
          foregroundStyle={theme.inkSecondary}
          multilineTextAlignment="center"
          lineSpacing={3}
        >
          只需粘贴电脑端 Magpie 远程控制台链接，即可一站式掌握实时路由脉搏、订阅额度、省钱战报与透明小组件。
        </Text>
      </VStack>
      <VStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <Button
          buttonStyle={adaptiveProminentButtonStyle()}
          frame={{ maxWidth: "infinity" }}
          action={() => {
            hapticLight()
            setSettingsOpen(true)
          }}
        >
          <Text font={Type.body} fontWeight="semibold" frame={{ maxWidth: "infinity" }}>
            连接我的远程 Magpie
          </Text>
        </Button>
        <Button
          buttonStyle={adaptiveSecondaryButtonStyle()}
          frame={{ maxWidth: "infinity" }}
          action={() => {
            hapticLight()
            updateSettings({ ...settings, demoMode: true })
          }}
        >
          <Text font={Type.body} fontWeight="medium" frame={{ maxWidth: "infinity" }}>
            先看演示效果
          </Text>
        </Button>
      </VStack>
    </GlassCard>
  )

  const wrapPage = (title: string, content: JSX.Element) => (
    <NavigationStack>
      <ScrollView
        navigationTitle={title}
        navigationBarTitleDisplayMode="large"
        background={theme.canvas}
        refreshable={async () => {
          hapticLight()
          await loadSnapshot(settings, connection, false)
        }}
        toolbar={{
          topBarLeading: (
            <Button
              title="关闭"
              systemImage="xmark"
              action={dismiss}
            />
          ),
          topBarTrailing: (
            <HStack spacing={14}>
              <Button
                title="刷新"
                systemImage="arrow.clockwise"
                action={() => {
                  hapticLight()
                  void loadSnapshot(settings, connection, false)
                }}
              />
              <Button
                title="设置"
                systemImage="slider.horizontal.3"
                action={() => {
                  hapticLight()
                  setSettingsOpen(true)
                }}
              />
            </HStack>
          ),
        }}
      >
        <VStack
          alignment="leading"
          spacing={Space.sectionGap}
          padding={{ horizontal: Space.pageX, top: 8, bottom: 28 }}
          frame={{ maxWidth: "infinity" }}
        >
          {toast ? (
            <HStack
              spacing={8}
              padding={{ horizontal: 14, vertical: 10 }}
              background={
                <Capsule fill={toast.ok ? theme.sageSoft : theme.coralSoft} />
              }
              frame={{ maxWidth: "infinity" }}
            >
              <Image
                systemName={toast.ok ? "checkmark.circle.fill" : "exclamationmark.triangle.fill"}
                font={14}
                foregroundStyle={toast.ok ? theme.sage : theme.coral}
              />
              <Text
                font={Type.caption}
                fontWeight="semibold"
                foregroundStyle={toast.ok ? theme.sage : theme.coral}
                lineLimit={2}
              >
                {toast.text}
              </Text>
              <Spacer />
            </HStack>
          ) : null}

          {errorMsg ? (
            <InlineBanner
              icon="wifi.exclamationmark"
              title="远程连接受阻"
              message={errorMsg}
              tone="coral"
              paletteId={settings.palette}
              actionLabel="去设置"
              onAction={() => setSettingsOpen(true)}
            />
          ) : null}

          {!snapshot && loading ? (
            <VStack spacing={Space.sectionGap} frame={{ maxWidth: "infinity" }}>
              <SkeletonCard paletteId={settings.palette} height={148} />
              <SkeletonCard paletteId={settings.palette} height={172} />
              <SkeletonCard paletteId={settings.palette} height={130} />
            </VStack>
          ) : !snapshot ? (
            renderOnboarding()
          ) : (
            content
          )}
        </VStack>
      </ScrollView>
    </NavigationStack>
  )

  return (
    <TabView
      selection={activeTab}
      tint={theme.accent}
      sheet={{
        isPresented: settingsOpen,
        onChanged: setSettingsOpen,
        content: (
          <SettingsSheet
            settings={settings}
            connection={connection}
            onSaveConnection={(cfg) => {
              saveConnectionConfig(cfg)
              setConnection(cfg)
            }}
            onClearConnection={() => {
              clearConnectionConfig()
              setConnection(null)
              if (!settings.demoMode) setSnapshot(null)
            }}
            onUpdateSettings={updateSettings}
            onDismiss={() => setSettingsOpen(false)}
          />
        ),
      }}
    >
      <Tab title="总览" systemImage="waveform.path.ecg" value="overview">
        {wrapPage(
          "Magpie 总览",
          snapshot ? (
            <OverviewTab
              snapshot={snapshot}
              settings={settings}
              busyAction={busyAction}
              onChangePeriod={handleChangePeriod}
              onToggleGatewayPause={handleToggleGatewayPause}
              onOpenControlTab={() => {
                setInsightsSegment("control")
                activeTab.setValue("insights")
              }}
              onOpenTraceTab={() => {
                setInsightsSegment("trace")
                activeTab.setValue("insights")
              }}
              onRefresh={() => void loadSnapshot(settings, connection, false)}
            />
          ) : (
            <QuietEmptyState
              systemImage="waveform"
              title="等待连接"
              message="连接后即可查看实时总览。"
              paletteId={settings.palette}
            />
          )
        )}
      </Tab>

      <Tab title="额度" systemImage="gauge.with.dots.needle.67percent" value="quotas">
        {wrapPage(
          "订阅额度",
          snapshot ? (
            <QuotasTab
              snapshot={snapshot}
              settings={settings}
              busyAction={busyAction}
              onTogglePin={handleTogglePin}
              onRefreshSingleQuota={handleRefreshSingleQuota}
              onRefreshAllQuotas={handleRefreshAllQuotas}
            />
          ) : (
            <QuietEmptyState
              systemImage="gauge.with.dots.needle.67percent"
              title="等待连接"
              message="连接后即可查看全部订阅额度。"
              paletteId={settings.palette}
            />
          )
        )}
      </Tab>

      <Tab title="洞察" systemImage="sparkles.rectangle.stack" value="insights">
        {wrapPage(
          "洞察与管控",
          snapshot ? (
            <InsightsTab
              snapshot={snapshot}
              settings={settings}
              segment={insightsSegment}
              busyAction={busyAction}
              providerTestStatus={providerTestStatus}
              onChangeSegment={(seg) =>
                runWithSpring(() => setInsightsSegment(seg), Motion.surfaceSpring())
              }
              onToggleGatewayPause={handleToggleGatewayPause}
              onLiftCooldown={handleLiftCooldown}
              onSwitchAgentModel={handleSwitchAgentModel}
              onRescanAgents={handleRescanAgents}
              onTestProvider={handleTestProvider}
            />
          ) : (
            <QuietEmptyState
              systemImage="sparkles.rectangle.stack"
              title="等待连接"
              message="连接后即可查看轨迹与远程管控。"
              paletteId={settings.palette}
            />
          )
        )}
      </Tab>
    </TabView>
  )
}
