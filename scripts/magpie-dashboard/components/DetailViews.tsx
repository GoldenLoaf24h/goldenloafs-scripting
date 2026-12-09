import {
  BarChart,
  Button,
  Capsule,
  Chart,
  HStack,
  Image,
  List,
  NavigationStack,
  Picker,
  RoundedRectangle,
  Section,
  Spacer,
  Text,
  VStack,
  useMemo,
  useState,
  type CommonViewProps,
} from "scripting"
import type {
  DashboardSnapshot,
  MagpieGroupEntry,
  MagpieMcpServer,
  MagpieProviderEntry,
  MagpieSettings,
  NormalizedQuotaCard,
  NormalizedTraceItem,
  QuotaSortMode,
} from "../models/types"
import { providerFirstModel } from "../services/magpie_client"
import {
  formatBytes,
  formatClockHHMMSS,
  formatCount,
  formatDecodeSpeed,
  formatLatency,
  formatMoney,
  formatTokensCompact,
  friendlyPeriodLabel,
  friendlyRoutingMode,
  relativeTimeText,
  shortModelName,
} from "../utils/format"
import { hapticLight, hapticSelection, Motion, runWithSpring } from "../utils/motion"
import {
  computeGatewayIntelligence,
  computeHeatmapSummary,
  computeTokenSpectrum,
} from "../utils/scoring"
import {
  adaptiveProminentButtonStyle,
  heroAccentGradient,
  Radius,
  spendHeroGradient,
  SystemTint,
  Type,
} from "../utils/theme"
import { HealthTab } from "./HealthTab"
import {
  CandidateProviderPoolSection,
  LiveRouteStage,
  mergeCandidateLadder,
} from "./LiveRouteStage"
import {
  ActivityHeatmapGrid,
  AnimatedChartReveal,
  AnimatedSpectrumBar,
  ChartDates,
  ProgressRing,
  QuietEmptyState,
  QuotaProgressBar,
  StatTile,
  StatusDot,
  StatusPill,
} from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
import { QuotasTab } from "./QuotasTab"
import { GatewayControlSections, type GatewayControlProps } from "./RoutingTab"
import { Hairline, HeroGlassCard, insetListRowProps, SurfaceCard } from "./Surface"

/**
 * 二级页面 1：模型消费、路由省钱、Token 光谱、28 天活跃热力矩阵与 4 维算法效能深度战报
 */
function sheetToolbar(onDismiss?: () => void) {
  return onDismiss ? { topBarTrailing: <Button title="完成" action={onDismiss} /> } : undefined
}

function wrapSheet(page: any, onDismiss?: () => void) {
  return onDismiss ? <NavigationStack>{page}</NavigationStack> : page
}

export function AnalyticsDetailView(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  navigationTransition?: CommonViewProps["navigationTransition"]
}) {
  const { snapshot, settings } = props
  const { usage, saved, fxRate } = snapshot
  const savedUsd = Math.max(0, (saved.alone || 0) - (saved.cost || 0))
  const savedPct = saved.alone > 0 && savedUsd > 0 ? Math.round((savedUsd / saved.alone) * 100) : 0
  const intel = useMemo(() => computeGatewayIntelligence(snapshot), [snapshot])
  const tokenSpectrum = useMemo(() => computeTokenSpectrum(usage), [usage])
  const heatmapSummary = useMemo(() => computeHeatmapSummary(snapshot.heatmap ?? []), [snapshot.heatmap])

  const savedDayMarks = useMemo(() => {
    const days = (saved.days ?? []).slice(-14)
    return days.map((d) => ({
      label: d.day.length >= 10 ? d.day.slice(5) : d.day,
      value: Math.max(0, (d.alone || 0) - (d.cost || 0)),
    }))
  }, [saved.days])
  const hasSavedTrend = savedDayMarks.length >= 2 && savedDayMarks.some((d) => d.value > 0)

  const models = useMemo(
    () =>
      [...(usage.models ?? [])]
        .filter((m) => m && typeof m.id === "string" && (m.calls > 0 || (m.cost ?? 0) > 0))
        .sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0) || b.calls - a.calls),
    [usage.models]
  )

  const totalModelCalls = Math.max(1, models.reduce((s, m) => s + (m.calls || 0), 0))
  const groupSavings = useMemo(
    () =>
      (saved.groups ?? [])
        .filter((g) => g && g.alone > g.cost)
        .sort((a, b) => b.alone - b.cost - (a.alone - a.cost)),
    [saved.groups]
  )

  return (
    <List
      listStyle="insetGroup"
      navigationTitle={`${friendlyPeriodLabel(snapshot.period)}深度战报`}
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
    >
      {/* 顶部省钱与算法综合评分舱 */}
      <Section>
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={spendHeroGradient(savedUsd > 0, false)} spacing={12}>
            <HStack alignment="center" spacing={12} frame={{ maxWidth: "infinity" }}>
              <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <HStack spacing={6} alignment="center">
                  <Text font={Type.caption} foregroundStyle="secondaryLabel">
                    路由省钱战报
                  </Text>
                  {savedPct > 0 ? <StatusPill label={`省 ${savedPct}%`} color={SystemTint.good} icon="sparkles" /> : null}
                </HStack>
                <Text font={Type.hero} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} lineLimit={1} minScaleFactor={0.75}>
                  {formatMoney(savedUsd, settings.currency, fxRate)}
                </Text>
                <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                  {`实花 ${formatMoney(saved.cost || 0, settings.currency, fxRate)} · 单跑 ${formatMoney(saved.alone || 0, settings.currency, fxRate)}`}
                </Text>
              </VStack>

              <ProgressRing
                fraction={intel.total / 100}
                size={60}
                lineWidth={5.5}
                color={intel.gradeColor}
                glow={true}
                delayMs={40}
              >
                <VStack alignment="center" spacing={0}>
                  <Text font={16} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} foregroundStyle="label">
                    {`${intel.total}`}
                  </Text>
                  <Text font={9} fontWeight="bold" foregroundStyle={intel.gradeColor}>
                    {intel.grade}
                  </Text>
                </VStack>
              </ProgressRing>
            </HStack>
          </HeroGlassCard>
        </VStack>
      </Section>

      {/* Token 构成光谱条（全量利用 usage.cache_read / input / reasoning / output） */}
      {tokenSpectrum.length > 0 ? (
        <Section header={<Text>Token 构成光谱</Text>}>
          <VStack {...insetListRowProps()}>
            <SurfaceCard padding={13}>
              <AnimatedSpectrumBar segments={tokenSpectrum} height={10} />
            </SurfaceCard>
          </VStack>
        </Section>
      ) : null}

      {/* 4 维算法效能分解 */}
      <Section
        header={
          <HStack>
            <Text>算法效能四维评估</Text>
            <Spacer />
            <Text font={Type.micro} fontWeight="semibold" foregroundStyle={intel.gradeColor}>
              {intel.headline}
            </Text>
          </HStack>
        }
      >
        <VStack {...insetListRowProps()}>
          <SurfaceCard padding={13} spacing={10}>
            {intel.dimensions.map((dim, idx) => (
              <VStack key={dim.key} alignment="leading" spacing={5} frame={{ maxWidth: "infinity" }}>
                <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
                  <StatusDot color={dim.color} size={6} />
                  <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label">
                    {dim.label}
                  </Text>
                  <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
                    {dim.detail}
                  </Text>
                  <Spacer />
                  <Text font={Type.subhead} fontWeight="bold" fontDesign="rounded" foregroundStyle={dim.color} monospacedDigit={true}>
                    {`${dim.score}`}
                  </Text>
                </HStack>
                <QuotaProgressBar fraction={dim.score / 100} tint={dim.color} height={5} delayMs={idx * 40} />
              </VStack>
            ))}
          </SurfaceCard>
        </VStack>
      </Section>

      {/* 每日路由省钱趋势（来自 /api/saved.days） */}
      {hasSavedTrend ? (
        <Section header={<Text>每日省钱趋势</Text>}>
          <VStack {...insetListRowProps()}>
            <SurfaceCard padding={13} spacing={8}>
              <AnimatedChartReveal delayMs={80}>
                <Chart frame={{ height: 118 }} chartLegend="hidden" chartXAxis="hidden">
                  <BarChart
                    marks={savedDayMarks.map((d) => ({
                      label: d.label,
                      value: d.value,
                      cornerRadius: 4,
                      foregroundStyle: SystemTint.good,
                    }))}
                  />
                </Chart>
              </AnimatedChartReveal>
              <ChartDates labels={savedDayMarks.map((d) => d.label)} />
            </SurfaceCard>
          </VStack>
        </Section>
      ) : null}

      {/* 28 天活跃热力矩阵（来自 /api/heatmap） */}
      {heatmapSummary.weeks.length > 0 ? (
        <Section header={<Text>28 天活跃热力矩阵</Text>}>
          <VStack {...insetListRowProps()}>
            <SurfaceCard padding={13}>
              <ActivityHeatmapGrid summary={heatmapSummary} />
            </SurfaceCard>
          </VStack>
        </Section>
      ) : null}

      <Section header={<Text>Token 与吞吐明细</Text>}>
        <HStack spacing={8} {...insetListRowProps()}>
          <StatTile label="输入 Token" value={formatTokensCompact(usage.input || 0)} detail={`缓存 ${formatTokensCompact(usage.cache_read || 0)}`} color={SystemTint.accent} />
          <StatTile label="输出 Token" value={formatTokensCompact(usage.output || 0)} detail={`思考 ${formatTokensCompact(usage.reasoning || 0)}`} color={SystemTint.good} />
        </HStack>
        <HStack spacing={8} {...insetListRowProps()} padding={{ top: 8 }}>
          <StatTile label="解码速率" value={formatDecodeSpeed(usage.decode_out, usage.decode_ms)} detail={`首字 ${formatLatency(usage.timed ? (usage.ttft_ms || 0) / usage.timed : 0)}`} color={SystemTint.info} />
          <StatTile label="上下行流量" value={formatBytes((usage.up_bytes || 0) + (usage.down_bytes || 0))} detail={`重试 ${usage.retried || 0} 次`} color={SystemTint.warn} />
        </HStack>
      </Section>

      {groupSavings.length > 0 ? (
        <Section header={<Text>各路由组省钱贡献</Text>}>
          {groupSavings.map((g, idx) => {
            const diff = Math.max(0, g.alone - g.cost)
            const ratio = g.alone > 0 ? diff / g.alone : 0
            return (
              <VStack key={g.id} alignment="leading" spacing={6} padding={{ vertical: 2 }}>
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <Text font={Type.subhead} fontWeight="semibold" lineLimit={1}>
                    {g.name}
                  </Text>
                  <Spacer />
                  <Text font={Type.subhead} fontWeight="semibold" foregroundStyle={SystemTint.good} monospacedDigit={true}>
                    {`省 ${formatMoney(diff, settings.currency, fxRate)}`}
                  </Text>
                </HStack>
                <QuotaProgressBar fraction={ratio} tint={SystemTint.good} delayMs={idx * 40} />
                <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                  {`${formatCount(g.calls)} 次 · 实花 ${formatMoney(g.cost, settings.currency, fxRate)} / 单跑 ${formatMoney(g.alone, settings.currency, fxRate)}`}
                </Text>
              </VStack>
            )
          })}
        </Section>
      ) : null}

      <Section header={<Text>{`全部模型排行 (${models.length})`}</Text>}>
        {models.length > 0 ? (
          models.map((m, idx) => {
            const name = m.name || shortModelName(m.model || m.id)
            const share = Math.min(1, (m.calls || 0) / totalModelCalls)
            const ttft = m.timed && m.timed > 0 ? (m.ttft_ms || 0) / m.timed : 0
            return (
              <VStack key={`${m.id}:${idx}`} alignment="leading" spacing={5} padding={{ vertical: 3 }}>
                <HStack spacing={9} alignment="center" frame={{ maxWidth: "infinity" }}>
                  <ProviderIcon id={m.provider} icon={snapshot.iconMap[m.provider ?? ""]} name={name} size={26} />
                  <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                    <Text font={Type.subhead} fontWeight="semibold" lineLimit={1}>
                      {name}
                    </Text>
                    <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                      {`${formatCount(m.calls)} 次${ttft > 0 ? ` · 首字 ${formatLatency(ttft)}` : ""}${m.errors ? ` · ${m.errors} 错` : ""}`}
                    </Text>
                  </VStack>
                  <Text font={Type.subhead} fontWeight="semibold" fontDesign="rounded" monospacedDigit={true}>
                    {formatMoney(m.cost || 0, settings.currency, fxRate)}
                  </Text>
                </HStack>
                <QuotaProgressBar fraction={share} tint={SystemTint.accent} delayMs={Math.min(160, idx * 40)} />
              </VStack>
            )
          })
        ) : (
          <QuietEmptyState systemImage="chart.bar" title="暂无模型明细" message="当前统计周期内暂无模型调用记录。" />
        )}
      </Section>
    </List>
  )
}

/**
 * 二级页面 2：总览双向 Hero-Zoom 实时路由指挥舱（进入与返回均有丝滑缩放过渡）
 */
export function LiveRoutingPortalView(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  navigationTransition?: CommonViewProps["navigationTransition"]
  childSheet?: CommonViewProps["sheet"]
  onOpenTraceDetail: (trace: NormalizedTraceItem, source?: string) => void
  onOpenTraceStream: (source?: string) => void
}) {
  const { snapshot, settings } = props
  const [focusedTraceId, setFocusedTraceId] = useState<number | null>(null)
  const [subTab, setSubTab] = useState<"pool" | "recent">("pool")
  const discAnim = Motion.disclosure()

  const activeInFlightCount = useMemo(
    () => snapshot.traces.filter((t) => !t.done).length,
    [snapshot.traces]
  )

  const stageTrace = useMemo(() => {
    if (focusedTraceId !== null) {
      const found = snapshot.traces.find((t) => t.id === focusedTraceId)
      if (found) return found
    }
    return snapshot.traces.find((t) => !t.done) || snapshot.traces[0] || null
  }, [snapshot.traces, focusedTraceId])

  const isPinnedHistory = Boolean(focusedTraceId !== null && stageTrace && stageTrace.id === focusedTraceId)
  const stageCandidates = useMemo(() => (stageTrace ? mergeCandidateLadder(stageTrace) : []), [stageTrace])
  const recentTraces = useMemo(() => snapshot.traces.slice(0, 12), [snapshot.traces])

  return (
    <List
      listStyle="insetGroup"
      navigationTitle="实时路由轨迹"
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
      sheet={props.childSheet}
    >
      <Section>
        <VStack {...insetListRowProps()}>
          <LiveRouteStage
            snapshot={snapshot}
            settings={settings}
            trace={stageTrace}
            candidates={stageCandidates}
            isPinnedHistory={isPinnedHistory}
            activeInFlightCount={activeInFlightCount}
            onClearPinnedHistory={() => setFocusedTraceId(null)}
            onOpenTraceDetail={(t) => props.onOpenTraceDetail(t, `portal-stage-trace:${t.id}`)}
          />
        </VStack>

        <VStack {...insetListRowProps()} padding={{ top: 10 }}>
          <Picker
            title="子视图"
            pickerStyle="segmented"
            value={subTab}
            onChanged={(val: string) => {
              hapticSelection()
              runWithSpring(() => setSubTab(val as "pool" | "recent"), discAnim)
            }}
          >
            <Text tag="pool">供应商优选池</Text>
            <Text tag="recent">{`最近轨迹 (${recentTraces.length})`}</Text>
          </Picker>
        </VStack>
      </Section>

      {subTab === "pool" ? (
        <CandidateProviderPoolSection snapshot={snapshot} candidates={stageCandidates} />
      ) : (
        <Section
          header={
            <HStack>
              <Text>最近请求（轻点回放，右侧进诊断）</Text>
              <Spacer />
              <Button
                buttonStyle="plain"
                matchedTransitionSource={props.zoomNamespace ? { namespace: props.zoomNamespace, id: "portal-stream" } : undefined}
                action={() => {
                  hapticLight()
                  props.onOpenTraceStream("portal-stream")
                }}
              >
                <Text font={Type.micro} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
                  全部筛选
                </Text>
              </Button>
            </HStack>
          }
        >
          {recentTraces.length > 0 ? (
            recentTraces.map((trace) => {
              const isFocused = stageTrace?.id === trace.id
              const dotColor = trace.isError
                ? SystemTint.danger
                : !trace.done
                  ? SystemTint.info
                  : trace.rerouted
                    ? SystemTint.warn
                    : SystemTint.good
              return (
                <HStack key={trace.id} alignment="center" spacing={8} padding={{ vertical: 2 }} frame={{ maxWidth: "infinity" }}>
                  <Button
                    buttonStyle="plain"
                    frame={{ maxWidth: "infinity", alignment: "leading" }}
                    action={() => {
                      hapticSelection()
                      runWithSpring(
                        () => setFocusedTraceId((cur: number | null) => (cur === trace.id ? null : trace.id)),
                        Motion.heroSpring()
                      )
                    }}
                  >
                    <HStack spacing={8} alignment="center" frame={{ maxWidth: "infinity", alignment: "leading" }}>
                      <StatusDot color={dotColor} size={isFocused ? 8 : 6} />
                      <ProviderIcon
                        id={trace.order?.[0]?.provider || trace.provider}
                        icon={snapshot.iconMap[trace.order?.[0]?.provider || ""] || trace.providerIcon || snapshot.iconMap[trace.provider]}
                        name={trace.order?.[0]?.name || trace.provider || trace.servedModel}
                        size={26}
                      />
                      <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                        <Text
                          font={Type.subhead}
                          fontWeight={isFocused ? "bold" : "semibold"}
                          foregroundStyle={isFocused ? SystemTint.accent : "label"}
                          lineLimit={1}
                        >
                          {shortModelName(trace.servedModel)}
                        </Text>
                        <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                          {`${formatClockHHMMSS(trace.time)} · ${trace.groupName || trace.agent}`}
                        </Text>
                      </VStack>
                      <Text
                        font={Type.caption}
                        fontWeight={!trace.done || trace.isError ? "semibold" : "medium"}
                        foregroundStyle={!trace.done || trace.isError ? dotColor : "secondaryLabel"}
                        monospacedDigit={true}
                      >
                        {trace.done ? formatLatency(trace.ms) : "流式中"}
                      </Text>
                    </HStack>
                  </Button>
                  <Button
                    buttonStyle="plain"
                    matchedTransitionSource={props.zoomNamespace ? { namespace: props.zoomNamespace, id: `portal-trace:${trace.id}` } : undefined}
                    action={() => {
                      hapticLight()
                      props.onOpenTraceDetail(trace, `portal-trace:${trace.id}`)
                    }}
                  >
                    <Image systemName="chevron.right.circle.fill" font={17} foregroundStyle={isFocused ? SystemTint.accent : "tertiaryLabel"} />
                  </Button>
                </HStack>
              )
            })
          ) : (
            <QuietEmptyState
              systemImage="point.3.connected.trianglepath.dotted"
              title="暂无实时轨迹"
              message="等待 Agent 发起请求，数据会自动实时同步。"
            />
          )}
        </Section>
      )}
    </List>
  )
}

/**
 * 二级页面 2B：总览双向 Hero-Zoom 订阅额度全景页
 */
export function QuotasPortalView(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  busyAction: string | null
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  navigationTransition?: CommonViewProps["navigationTransition"]
  childSheet?: CommonViewProps["sheet"]
  onChangeSortMode: (mode: QuotaSortMode) => void
  onOpenQuota: (quota: NormalizedQuotaCard, source: string) => void
  onTogglePin: (quotaKey: string) => void
  onRefreshSingleQuota: (quota: NormalizedQuotaCard) => void
  onRefreshAllQuotas: () => void
}) {
  return (
    <List
      listStyle="insetGroup"
      listRowSpacing={10}
      navigationTitle="订阅额度"
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
      sheet={props.childSheet}
    >
      <QuotasTab
        snapshot={props.snapshot}
        settings={props.settings}
        namespace={props.zoomNamespace}
        busyAction={props.busyAction}
        onChangeSortMode={props.onChangeSortMode}
        onOpenQuota={props.onOpenQuota}
        onTogglePin={props.onTogglePin}
        onRefreshSingleQuota={props.onRefreshSingleQuota}
        onRefreshAllQuotas={props.onRefreshAllQuotas}
      />
    </List>
  )
}

/**
 * 二级页面 2C：总览双向 Hero-Zoom 网关与提供商管控页
 */
export function ControlPortalView(
  props: GatewayControlProps & {
    navigationTransition?: CommonViewProps["navigationTransition"]
    childSheet?: CommonViewProps["sheet"]
  }
) {
  return (
    <List
      listStyle="insetGroup"
      listRowSpacing={10}
      navigationTitle="网关与提供商管控"
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
      sheet={props.childSheet}
    >
      <GatewayControlSections
        snapshot={props.snapshot}
        settings={props.settings}
        zoomNamespace={props.zoomNamespace}
        busyAction={props.busyAction}
        providerTestStatus={props.providerTestStatus}
        onOpenGroupDetail={props.onOpenGroupDetail}
        onOpenProviderDetail={props.onOpenProviderDetail}
        onToggleGatewayPause={props.onToggleGatewayPause}
        onLiftCooldown={props.onLiftCooldown}
        onSwitchAgentModel={props.onSwitchAgentModel}
        onRescanAgents={props.onRescanAgents}
        onTestProvider={props.onTestProvider}
      />
    </List>
  )
}

/**
 * 二级页面 2D：总览双向 Hero-Zoom 健康体检页
 */
export function HealthPortalView(props: {
  snapshot: DashboardSnapshot
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  navigationTransition?: CommonViewProps["navigationTransition"]
  childSheet?: CommonViewProps["sheet"]
  onOpenMcpDetail: (server: MagpieMcpServer, source: string) => void
}) {
  return (
    <List
      listStyle="insetGroup"
      listRowSpacing={10}
      navigationTitle="健康体检"
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
      sheet={props.childSheet}
    >
      <HealthTab snapshot={props.snapshot} zoomNamespace={props.zoomNamespace} onOpenMcpDetail={props.onOpenMcpDetail} />
    </List>
  )
}

/**
 * 二级/三级页面 2E：单个供应商账号详细数据与实时测活页
 */
export function ProviderDetailView(props: {
  provider: MagpieProviderEntry
  snapshot: DashboardSnapshot
  busyAction: string | null
  testResult?: { ok: boolean; message: string }
  navigationTransition?: CommonViewProps["navigationTransition"]
  onTestProvider: (providerId: string, model?: string) => void
  onDismiss?: () => void
}) {
  const { provider, snapshot, testResult } = props
  const testing = props.busyAction === `test:${provider.id}`
  const models = provider.models ?? []
  const keyList = provider.keyList ?? []
  const accountRests = provider.accountRests ? Object.entries(provider.accountRests).filter(([, v]) => v && v.length > 0) : []

  const heroHex = provider.off
    ? "#8E8E93"
    : testResult
      ? testResult.ok
        ? "#34C759"
        : "#FF3B30"
      : provider.ready === false
        ? "#FF9500"
        : "#5856D6"

  const statusLabel = provider.off
    ? "已停用"
    : testResult
      ? testResult.message
      : provider.ready === false
        ? "待配置"
        : "就绪"
  const statusColor = provider.off
    ? "secondaryLabel"
    : testResult
      ? testResult.ok
        ? SystemTint.good
        : SystemTint.danger
      : provider.ready === false
        ? SystemTint.warn
        : SystemTint.good

  return wrapSheet(
    <List
      listStyle="insetGroup"
      navigationTitle={provider.name || provider.id}
      toolbar={sheetToolbar(props.onDismiss)}
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
    >
      <Section>
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={heroAccentGradient(heroHex)} spacing={12}>
            <HStack alignment="center" spacing={12} frame={{ maxWidth: "infinity" }}>
              <ProviderIcon
                id={provider.id}
                icon={provider.icon || snapshot.iconMap[provider.id]}
                name={provider.name || provider.id}
                size={42}
              />
              <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text font={Type.title} fontWeight="bold" lineLimit={1}>
                  {provider.name || provider.id}
                </Text>
                <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
                  {[provider.preset, provider.billingKind || provider.billing, `${models.length} 个已启用模型`].filter(Boolean).join(" · ")}
                </Text>
              </VStack>
              <StatusPill label={statusLabel} color={statusColor} />
            </HStack>

            <Button
              buttonStyle={adaptiveProminentButtonStyle()}
              tint={SystemTint.accent}
              disabled={Boolean(props.busyAction) || snapshot.isDemo || provider.off === true}
              frame={{ maxWidth: "infinity" }}
              action={() => {
                hapticLight()
                props.onTestProvider(provider.id, providerFirstModel(provider))
              }}
            >
              <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
                <Image systemName="bolt.horizontal.circle.fill" font={14} />
                <Text font={Type.subhead} fontWeight="semibold">
                  {testing ? "正在测活连通性..." : "立即测活连通性"}
                </Text>
              </HStack>
            </Button>
          </HeroGlassCard>
        </VStack>
      </Section>

      <Section header={<Text>通道概况</Text>}>
        <HStack>
          <Text font={Type.subhead} foregroundStyle="secondaryLabel">通道标识</Text>
          <Spacer />
          <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>{provider.id}</Text>
        </HStack>
        {provider.preset ? (
          <HStack>
            <Text font={Type.subhead} foregroundStyle="secondaryLabel">所属提供商</Text>
            <Spacer />
            <Text font={Type.subhead} fontWeight="medium">{provider.preset}</Text>
          </HStack>
        ) : null}
        {(provider.billingKind || provider.billing) ? (
          <HStack>
            <Text font={Type.subhead} foregroundStyle="secondaryLabel">认证与计费类型</Text>
            <Spacer />
            <Text font={Type.subhead} fontWeight="medium">{provider.billingKind || provider.billing}</Text>
          </HStack>
        ) : null}
        {provider.account?.user ? (
          <HStack>
            <Text font={Type.subhead} foregroundStyle="secondaryLabel">绑定账号</Text>
            <Spacer />
            <Text font={Type.subhead} foregroundStyle="secondaryLabel" lineLimit={1}>{provider.account.user}</Text>
          </HStack>
        ) : null}
      </Section>

      {keyList.length > 0 ? (
        <Section header={<Text>{`密钥池 (${keyList.length})`}</Text>}>
          {keyList.map((k, idx) => (
            <HStack key={`${k.name || "key"}:${idx}`} alignment="center" spacing={8}>
              <StatusDot color={k.rest ? SystemTint.warn : k.on === false ? "secondaryLabel" : SystemTint.good} size={7} />
              <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text font={Type.subhead} fontWeight="medium" lineLimit={1}>
                  {k.name || `Key #${idx + 1}`}
                </Text>
                {k.masked ? (
                  <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                    {k.masked}
                  </Text>
                ) : null}
              </VStack>
              <StatusPill label={k.rest ? "冷却中" : k.on === false ? "停用" : "正常"} color={k.rest ? SystemTint.warn : k.on === false ? "secondaryLabel" : SystemTint.good} />
            </HStack>
          ))}
        </Section>
      ) : null}

      {accountRests.length > 0 ? (
        <Section header={<Text>{`账号冷却记录 (${accountRests.length})`}</Text>}>
          {accountRests.map(([acct, entries]) => (
            <VStack key={acct} alignment="leading" spacing={3} padding={{ vertical: 2 }}>
              <Text font={Type.subhead} fontWeight="semibold" lineLimit={1}>
                {acct}
              </Text>
              <Text font={Type.micro} foregroundStyle={SystemTint.warn} lineLimit={2}>
                {entries.map((e) => `${e.model ? shortModelName(e.model) : "全模型"} (${e.reason || "限流"})`).join(" · ")}
              </Text>
            </VStack>
          ))}
        </Section>
      ) : null}

      <Section header={<Text>{`已启用模型 (${models.length})`}</Text>}>
        {models.length > 0 ? (
          models.map((m, idx) => {
            const id = typeof m === "string" ? m : m.id || ""
            const label = typeof m === "string" ? shortModelName(m) : m.name || shortModelName(m.id || "")
            return (
              <HStack key={`${id}:${idx}`} alignment="center" spacing={8}>
                <StatusDot color={SystemTint.accent} size={6} />
                <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                  <Text font={Type.subhead} fontWeight="medium" lineLimit={1}>
                    {label}
                  </Text>
                  {id && id !== label ? (
                    <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
                      {id}
                    </Text>
                  ) : null}
                </VStack>
              </HStack>
            )
          })
        ) : (
          <QuietEmptyState systemImage="cube" title="暂无模型列表" message="该通道当前未上报已启用模型清单。" />
        )}
      </Section>
    </List>,
    props.onDismiss
  )
}

/**
 * 二级页面 3：智能路由组成员与顺位详情
 */
export function RoutingGroupDetailView(props: {
  group: MagpieGroupEntry
  iconMap: Record<string, string>
  navigationTransition?: CommonViewProps["navigationTransition"]
  onDismiss?: () => void
}) {
  const { group, iconMap } = props
  const members = group.memberInfo && group.memberInfo.length > 0
    ? group.memberInfo
    : (group.members ?? []).map((id) => ({ id, ready: true, provider: id.split("/")[0], name: shortModelName(id), model: id }))
  const readyCount = members.filter((m) => m.ready !== false).length

  return wrapSheet(
    <List
      listStyle="insetGroup"
      navigationTitle={group.name}
      toolbar={sheetToolbar(props.onDismiss)}
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
    >
      <Section header={<Text>策略概况</Text>}>
        <HStack>
          <Text font={Type.subhead} foregroundStyle="secondaryLabel">调度模式</Text>
          <Spacer />
          <Text font={Type.subhead} fontWeight="semibold">{friendlyRoutingMode(group.routing)}</Text>
        </HStack>
        <HStack>
          <Text font={Type.subhead} foregroundStyle="secondaryLabel">就绪状态</Text>
          <Spacer />
          <StatusPill
            label={`${readyCount}/${members.length} 路就绪`}
            color={readyCount > 0 ? SystemTint.good : SystemTint.warn}
          />
        </HStack>
        {group.effort ? (
          <HStack>
            <Text font={Type.subhead} foregroundStyle="secondaryLabel">推理强度</Text>
            <Spacer />
            <Text font={Type.subhead} fontWeight="medium">{group.effort}</Text>
          </HStack>
        ) : null}
        {group.rules && group.rules.length > 0 ? (
          <HStack>
            <Text font={Type.subhead} foregroundStyle="secondaryLabel">意图分流规则</Text>
            <Spacer />
            <Text font={Type.subhead} monospacedDigit={true}>{`${group.rules.length} 条`}</Text>
          </HStack>
        ) : null}
      </Section>

      <Section header={<Text>{`成员顺位列表 (${members.length})`}</Text>}>
        {members.map((m, idx) => (
          <HStack key={`${m.id}:${idx}`} spacing={10} alignment="center">
            <Text
              font={Type.caption}
              fontWeight="bold"
              fontDesign="rounded"
              foregroundStyle="secondaryLabel"
              monospacedDigit={true}
              frame={{ width: 20, alignment: "center" }}
            >
              {`${idx + 1}`}
            </Text>
            <ProviderIcon id={m.provider} icon={iconMap[m.provider ?? ""]} name={m.name || m.id} size={28} />
            <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
              <Text font={Type.subhead} fontWeight="semibold" lineLimit={1}>
                {m.name || shortModelName(m.model || m.id)}
              </Text>
              <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
                {m.id}
              </Text>
            </VStack>
            <StatusDot color={m.ready === false ? SystemTint.warn : SystemTint.good} size={7} />
          </HStack>
        ))}
      </Section>
    </List>,
    props.onDismiss
  )
}

/**
 * 二级页面 4：MCP 服务工具级调用与延迟详情
 */
export function McpServerDetailView(props: {
  server: MagpieMcpServer
  navigationTransition?: CommonViewProps["navigationTransition"]
  onDismiss?: () => void
}) {
  const { server } = props
  const okRate = server.calls > 0 ? Math.max(0, (server.calls - server.failed) / server.calls) : 1
  const tools = useMemo(() => [...(server.tools ?? [])].sort((a, b) => b.calls - a.calls), [server.tools])

  return wrapSheet(
    <List
      listStyle="insetGroup"
      navigationTitle={server.name}
      toolbar={sheetToolbar(props.onDismiss)}
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
    >
      <Section header={<Text>服务性能</Text>}>
        <HStack spacing={8} {...insetListRowProps()}>
          <StatTile label="总调用" value={formatCount(server.calls)} detail={`失败 ${server.failed}`} color={SystemTint.accent} />
          <StatTile label="成功率" value={`${Math.round(okRate * 100)}%`} detail={server.last ? `活跃于 ${relativeTimeText(server.last)}` : undefined} color={okRate >= 0.95 ? SystemTint.good : SystemTint.warn} />
        </HStack>
        <HStack spacing={8} {...insetListRowProps()} padding={{ top: 8 }}>
          <StatTile label="P50 延迟" value={formatLatency(server.p50 || 0)} color={SystemTint.good} />
          <StatTile label="P95 延迟" value={formatLatency(server.p95 || 0)} color={SystemTint.warn} />
        </HStack>
      </Section>

      {tools.length >= 2 ? (
        <Section header={<Text>工具调用分布图</Text>}>
          <AnimatedChartReveal delayMs={40}>
            <Chart frame={{ height: 140 }} chartLegend="hidden" chartXAxis="hidden">
              <BarChart
                marks={tools.slice(0, 8).map((t) => ({
                  label: t.name,
                  value: t.calls,
                  cornerRadius: 4,
                  foregroundStyle: t.failed > 0 ? SystemTint.warn : SystemTint.accent,
                }))}
              />
            </Chart>
          </AnimatedChartReveal>
        </Section>
      ) : null}

      <Section header={<Text>{`工具列表 (${tools.length})`}</Text>}>
        {tools.length > 0 ? (
          tools.map((tool, idx) => {
            const rate = tool.calls > 0 ? (tool.calls - tool.failed) / tool.calls : 1
            return (
              <VStack key={tool.name} alignment="leading" spacing={5} padding={{ vertical: 3 }}>
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <Text font={Type.subhead} fontWeight="semibold" lineLimit={1}>
                    {tool.name}
                  </Text>
                  <Spacer />
                  <Text
                    font={Type.caption}
                    foregroundStyle={tool.failed > 0 ? SystemTint.warn : "secondaryLabel"}
                    monospacedDigit={true}
                  >
                    {`${formatCount(tool.calls)} 次${tool.failed > 0 ? ` · ${tool.failed} 错` : ""}`}
                  </Text>
                </HStack>
                <QuotaProgressBar fraction={rate} tint={rate >= 0.95 ? SystemTint.good : SystemTint.warn} delayMs={Math.min(160, idx * 40)} />
                {tool.last_error ? (
                  <Text font={Type.micro} foregroundStyle={SystemTint.danger} lineLimit={2}>
                    {`最近错误：${tool.last_error}`}
                  </Text>
                ) : null}
              </VStack>
            )
          })
        ) : (
          <QuietEmptyState systemImage="wrench" title="暂无工具明细" message="该 MCP 服务尚未记录具体工具调用。" />
        )}
      </Section>
    </List>,
    props.onDismiss
  )
}

/**
 * 二级/三级页面 5：单条路由轨迹完整链路诊断
 */
export function TraceDetailView(props: {
  trace: NormalizedTraceItem
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  navigationTransition?: CommonViewProps["navigationTransition"]
  onDismiss?: () => void
}) {
  const { trace, snapshot, settings } = props
  const accent = !trace.done
    ? SystemTint.info
    : trace.isError
      ? SystemTint.danger
      : trace.rerouted
        ? SystemTint.warn
        : SystemTint.good
  const heroHex = !trace.done
    ? "#007AFF"
    : trace.isError
      ? "#FF3B30"
      : trace.rerouted
        ? "#FF9500"
        : "#34C759"

  const attempts = trace.tries ?? []
  const maxTryMs = Math.max(1, ...attempts.map((a) => a.ms ?? 0), trace.ms || 1)
  const candidates = useMemo(() => mergeCandidateLadder(trace), [trace])
  const winner = candidates.find((c) => c.status === "running") || candidates.find((c) => c.status === "success") || candidates[0]
  const upstreamId = winner?.providerId || trace.provider
  const upstreamIcon = snapshot.iconMap[upstreamId] || trace.providerIcon || snapshot.iconMap[trace.provider]

  return wrapSheet(
    <List
      listStyle="insetGroup"
      navigationTitle="路由链路诊断"
      toolbar={sheetToolbar(props.onDismiss)}
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
    >
      <Section>
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={heroAccentGradient(heroHex)} spacing={14}>
            <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
              <ProviderIcon
                id={trace.agent}
                icon={trace.agentIcon || snapshot.iconMap[trace.agent]}
                name={trace.agent}
                size={36}
              />
              <Image systemName="arrow.right" font={12} foregroundStyle="secondaryLabel" />
              <ProviderIcon
                id={upstreamId}
                icon={upstreamIcon}
                name={winner?.displayName || trace.provider || trace.servedModel}
                size={36}
              />
              <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text font={Type.title} fontWeight="bold" lineLimit={1}>
                  {shortModelName(trace.servedModel)}
                </Text>
                <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>
                  {`${trace.agent} → ${winner?.displayName || trace.provider || "上游"}${trace.groupName ? ` · ${trace.groupName}` : ""}`}
                </Text>
              </VStack>
              <StatusPill
                label={!trace.done ? "进行中" : trace.isError ? `HTTP ${trace.status || "ERR"}` : trace.rerouted ? "已改路" : `HTTP ${trace.status || 200}`}
                color={accent}
              />
            </HStack>

            {/* 统一 3 列遥测底座 */}
            <HStack
              alignment="center"
              spacing={0}
              padding={{ horizontal: 8, vertical: 10 }}
              frame={{ maxWidth: "infinity" }}
              background={<RoundedRectangle cornerRadius={Radius.inner} style="continuous" fill={SystemTint.badgeBg} />}
            >
              <VStack alignment="center" spacing={2} frame={{ maxWidth: "infinity" }}>
                <Text font={10} foregroundStyle="secondaryLabel">总耗时</Text>
                <Text font={Type.subhead} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} foregroundStyle={!trace.done ? accent : "label"}>
                  {trace.done ? formatLatency(trace.ms) : "流式中…"}
                </Text>
                <Text font={9.5} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                  {formatClockHHMMSS(trace.time)}
                </Text>
              </VStack>
              <Hairline vertical={true} height={32} />
              <VStack alignment="center" spacing={2} frame={{ maxWidth: "infinity" }}>
                <Text font={10} foregroundStyle="secondaryLabel">吞吐 / 推理</Text>
                <Text font={Type.subhead} fontWeight="bold" fontDesign="rounded" monospacedDigit={true}>
                  {trace.tokens > 0 ? formatTokensCompact(trace.tokens) : trace.effort || "—"}
                </Text>
                <Text font={9.5} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                  {trace.outTokens > 0 ? `输出 ${formatTokensCompact(trace.outTokens)}` : trace.effort ? `推理 ${trace.effort}` : "标准"}
                </Text>
              </VStack>
              <Hairline vertical={true} height={32} />
              <VStack alignment="center" spacing={2} frame={{ maxWidth: "infinity" }}>
                <Text font={10} foregroundStyle="secondaryLabel">跳数 / 费用</Text>
                <Text font={Type.subhead} fontWeight="bold" fontDesign="rounded" monospacedDigit={true}>
                  {`${Math.max(1, attempts.length)} / ${Math.max(trace.orderCount, attempts.length, 1)}`}
                </Text>
                <Text font={9.5} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                  {trace.costUsd > 0 ? formatMoney(trace.costUsd, settings.currency, snapshot.fxRate) : trace.groupRouting ? friendlyRoutingMode(trace.groupRouting) : "直连"}
                </Text>
              </VStack>
            </HStack>

            {trace.error ? (
              <Text font={Type.caption} foregroundStyle={SystemTint.danger} lineLimit={3}>
                {`错误详情：${trace.error}`}
              </Text>
            ) : null}
          </HeroGlassCard>
        </VStack>
      </Section>

      <Section header={<Text>{`上游尝试瀑布流 (${attempts.length})`}</Text>}>
        {attempts.length > 0 ? (
          attempts.map((attempt, idx) => {
            const failed = Boolean(attempt.error) || (attempt.status ?? 0) >= 400
            const active = !attempt.done && !trace.done
            const tone = active ? SystemTint.info : failed ? SystemTint.danger : SystemTint.good
            const frac = Math.min(1, Math.max(0.10, (attempt.ms ?? 0) / maxTryMs))
            return (
              <VStack key={idx} alignment="leading" spacing={6} padding={{ vertical: 3 }}>
                <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
                  <StatusDot color={tone} size={7} />
                  <Text font={Type.subhead} fontWeight="semibold" lineLimit={1} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                    {`#${idx + 1} ${shortModelName(attempt.served || attempt.model || attempt.id)}`}
                  </Text>
                  <Text font={Type.caption} fontWeight="semibold" foregroundStyle={tone} monospacedDigit={true}>
                    {active ? "流式中…" : `${attempt.status || "—"} · ${formatLatency(attempt.ms ?? 0)}`}
                  </Text>
                </HStack>
                <QuotaProgressBar fraction={frac} tint={tone} delayMs={idx * 40} />
                {attempt.error ? (
                  <Text font={Type.micro} foregroundStyle={SystemTint.danger} lineLimit={2}>
                    {attempt.error}
                  </Text>
                ) : null}
              </VStack>
            )
          })
        ) : (
          <QuietEmptyState systemImage="point.3.connected.trianglepath.dotted" title="暂无尝试明细" message="当前请求尚未记录上游分段尝试数据。" />
        )}
      </Section>

      {/* 按提供商合并后的候选路由池 */}
      <CandidateProviderPoolSection snapshot={snapshot} candidates={candidates} />

      <Section header={<Text>请求元信息</Text>}>
        <HStack>
          <Text font={Type.caption} foregroundStyle="secondaryLabel">请求目标</Text>
          <Spacer />
          <Text font={Type.caption} fontWeight="medium">{trace.requestedModel}</Text>
        </HStack>
        <HStack>
          <Text font={Type.caption} foregroundStyle="secondaryLabel">实际命中</Text>
          <Spacer />
          <Text font={Type.caption} fontWeight="medium">{trace.servedModel}</Text>
        </HStack>
        {trace.groupName ? (
          <HStack>
            <Text font={Type.caption} foregroundStyle="secondaryLabel">路由组</Text>
            <Spacer />
            <Text font={Type.caption} fontWeight="medium">{`${trace.groupName}${trace.groupRouting ? ` · ${friendlyRoutingMode(trace.groupRouting)}` : ""}`}</Text>
          </HStack>
        ) : null}
        {trace.session ? (
          <HStack>
            <Text font={Type.caption} foregroundStyle="secondaryLabel">会话 ID</Text>
            <Spacer />
            <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>{trace.session}</Text>
          </HStack>
        ) : null}
      </Section>
    </List>,
    props.onDismiss
  )
}

/**
 * 二级页面 6：供应商优选池全景（严格按提供商合并，丝滑弹簧展开看全部账号顺位）
 */
export function CandidatePoolDetailView(props: {
  trace: NormalizedTraceItem
  snapshot: DashboardSnapshot
  navigationTransition?: CommonViewProps["navigationTransition"]
  onDismiss?: () => void
}) {
  const { trace, snapshot } = props
  const candidates = useMemo(() => mergeCandidateLadder(trace), [trace])
  return wrapSheet(
    <List
      listStyle="insetGroup"
      navigationTitle="供应商优选池"
      toolbar={sheetToolbar(props.onDismiss)}
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
    >
      <Section>
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={heroAccentGradient("#5856D6")} spacing={8}>
            <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
              <ProviderIcon id={trace.agent} icon={trace.agentIcon || snapshot.iconMap[trace.agent]} name={trace.agent} size={32} />
              <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text font={Type.title} fontWeight="bold" lineLimit={1}>
                  {`${trace.groupName || "路由池"} · ${candidates.length} 路候选`}
                </Text>
                <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>
                  {`${trace.agent} 请求 ${shortModelName(trace.requestedModel)} · 命中 ${shortModelName(trace.servedModel)}`}
                </Text>
              </VStack>
            </HStack>
          </HeroGlassCard>
        </VStack>
      </Section>

      <CandidateProviderPoolSection snapshot={snapshot} candidates={candidates} />
    </List>,
    props.onDismiss
  )
}

/**
 * 二级页面 7：全部实时请求流（筛选 + 点击直接进入三级单条诊断）
 */
export function TraceStreamDetailView(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  navigationTransition?: CommonViewProps["navigationTransition"]
  childSheet?: CommonViewProps["sheet"]
  onSelectTrace: (trace: NormalizedTraceItem, source?: string) => void
  onDismiss?: () => void
}) {
  const { snapshot, settings } = props
  const [filter, setFilter] = useState<"all" | "active" | "rerouted" | "errors">("all")
  const discAnim = Motion.disclosure()
  const activeCount = useMemo(() => snapshot.traces.filter((t) => !t.done).length, [snapshot.traces])

  const filtered = useMemo(() => {
    const list = snapshot.traces.slice(0, 60)
    if (filter === "active") return list.filter((t) => !t.done)
    if (filter === "rerouted") return list.filter((t) => t.rerouted)
    if (filter === "errors") return list.filter((t) => t.isError)
    return list
  }, [snapshot.traces, filter])

  return wrapSheet(
    <List
      listStyle="insetGroup"
      navigationTitle="全部请求轨迹"
      toolbar={sheetToolbar(props.onDismiss)}
      navigationBarTitleDisplayMode="inline"
      navigationTransition={props.navigationTransition}
      sheet={props.childSheet}
    >
      <Section>
        <VStack {...insetListRowProps()}>
          <Picker
            title="轨迹筛选"
            pickerStyle="segmented"
            value={filter}
            onChanged={(next: string) => {
              hapticSelection()
              runWithSpring(() => setFilter(next as "all" | "active" | "rerouted" | "errors"), discAnim)
            }}
          >
            <Text tag="all">{`全部(${snapshot.traces.length})`}</Text>
            <Text tag="active">{activeCount > 0 ? `进行中(${activeCount})` : "进行中"}</Text>
            <Text tag="rerouted">已改路</Text>
            <Text tag="errors">异常</Text>
          </Picker>
        </VStack>
      </Section>

      <Section header={<Text>{`实时轨迹流 (${filtered.length})`}</Text>}>
        {filtered.length > 0 ? (
          filtered.map((trace) => {
            const dotColor = trace.isError
              ? SystemTint.danger
              : !trace.done
                ? SystemTint.info
                : trace.rerouted
                  ? SystemTint.warn
                  : SystemTint.good
            const metaParts = [
              formatClockHHMMSS(trace.time),
              trace.groupName || trace.agent,
              trace.tokens > 0 ? `${formatTokensCompact(trace.tokens)} tok` : "",
              trace.costUsd > 0 ? formatMoney(trace.costUsd, settings.currency, snapshot.fxRate) : "",
            ].filter(Boolean)

            return (
              <Button
                key={trace.id}
                buttonStyle="plain"
                action={() => {
                  hapticLight()
                  props.onSelectTrace(trace)
                }}
              >
                <HStack spacing={9} alignment="center" padding={{ vertical: 3 }} frame={{ maxWidth: "infinity" }}>
                  <StatusDot color={dotColor} size={7} />
                  <ProviderIcon
                    id={trace.order?.[0]?.provider || trace.provider}
                    icon={snapshot.iconMap[trace.order?.[0]?.provider || ""] || trace.providerIcon || snapshot.iconMap[trace.provider]}
                    name={trace.order?.[0]?.name || trace.provider || trace.servedModel}
                    size={26}
                  />
                  <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                    <HStack spacing={5} alignment="center">
                      <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                        {shortModelName(trace.servedModel)}
                      </Text>
                      {trace.effort ? (
                        <Text
                          font={9.5}
                          foregroundStyle="secondaryLabel"
                          padding={{ horizontal: 4.5, vertical: 1 }}
                          background={<Capsule fill={SystemTint.badgeBg} />}
                        >
                          {trace.effort}
                        </Text>
                      ) : null}
                      {trace.rerouted ? (
                        <Text
                          font={9.5}
                          fontWeight="semibold"
                          foregroundStyle={SystemTint.warn}
                          padding={{ horizontal: 4.5, vertical: 1 }}
                          background={<Capsule fill={SystemTint.warn} opacity={0.14} />}
                        >
                          {`×${trace.tries.length}`}
                        </Text>
                      ) : null}
                    </HStack>
                    <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                      {metaParts.join(" · ")}
                    </Text>
                  </VStack>
                  <Text
                    font={Type.caption}
                    fontWeight={!trace.done || trace.isError ? "semibold" : "medium"}
                    foregroundStyle={!trace.done || trace.isError ? dotColor : "secondaryLabel"}
                    monospacedDigit={true}
                  >
                    {trace.done ? formatLatency(trace.ms) : "流式中"}
                  </Text>
                  <Image systemName="chevron.right" font={10.5} foregroundStyle="tertiaryLabel" />
                </HStack>
              </Button>
            )
          })
        ) : (
          <QuietEmptyState
            systemImage="point.3.connected.trianglepath.dotted"
            title="该筛选下暂无记录"
            message="Agent 通过 Magpie 发起请求后会实时同步于此。"
          />
        )}
      </Section>
    </List>,
    props.onDismiss
  )
}
