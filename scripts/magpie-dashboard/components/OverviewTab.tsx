import {
  Button,
  Capsule,
  HStack,
  Image,
  LazyHStack,
  LazyVGrid,
  Menu,
  Picker,
  RoundedRectangle,
  ScrollView,
  Section,
  Spacer,
  Text,
  VStack,
  useMemo,
  type CommonViewProps,
} from "scripting"
import type {
  DashboardSnapshot,
  MagpieSettings,
  NormalizedQuotaCard,
  QuotaSortMode,
  UsagePeriod,
} from "../models/types"
import {
  computeCacheHitRatio,
  formatBytes,
  formatClockHHMM,
  formatCount,
  formatDecodeSpeed,
  formatLatency,
  formatMoney,
  formatTokensCompact,
  friendlyPeriodLabel,
} from "../utils/format"
import { hapticLight, hapticSelection, Motion, runWithSpring } from "../utils/motion"
import { computeGatewayIntelligence, QUOTA_SORT_LABELS, sortQuotasByMode } from "../utils/scoring"
import {
  QUOTA_SCALE,
  Radius,
  remainingQuotaColor,
  spendHeroGradient,
  SystemTint,
  Type,
} from "../utils/theme"
import {
  AnimatedBarColumn,
  HeroSparkBars,
  InlineBanner,
  ProgressRing,
  QuotaProgressBar,
  StatusDot,
  StatusPill,
} from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
import { Hairline, HeroGlassCard, insetListRowProps, SurfaceCard } from "./Surface"

const PLOT_HEIGHT = 64
const BAR_COL_WIDTH = 54
const SORT_OPTIONS: QuotaSortMode[] = ["abundant", "urgent", "pinned", "name"]

export function OverviewTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  onChangePeriod: (period: UsagePeriod) => void
  onChangeQuotaSort: (mode: QuotaSortMode) => void
  onOpenQuotasPortal: (source: string) => void
  onOpenQuotaDetail: (quota: NormalizedQuotaCard, source: string) => void
  onOpenAnalyticsDetail: (source: string) => void
  onOpenLiveRoutingPortal: (source: string) => void
  onOpenControlPortal: (source: string) => void
  onOpenHealthPortal: (source: string) => void
}) {
  const { snapshot, settings, zoomNamespace } = props
  const { usage, saved, fetchedAt, fxRate } = snapshot
  const roll = Motion.metricRoll()
  const heroAnim = Motion.heroSpring()

  const intel = useMemo(() => computeGatewayIntelligence(snapshot), [snapshot])
  const realQuotas = useMemo(
    () => sortQuotasByMode(snapshot.quotas.filter((q) => q.hasRealWindows), settings.quotaSortMode),
    [snapshot.quotas, settings.quotaSortMode]
  )
  const avgRemaining = useMemo(
    () =>
      realQuotas.length
        ? Math.round(realQuotas.reduce((sum, q) => sum + q.worstRemainingPercent, 0) / realQuotas.length)
        : null,
    [realQuotas]
  )
  const attentionCount = useMemo(
    () => realQuotas.filter((q) => q.worstRemainingPercent <= 40).length,
    [realQuotas]
  )

  const savedUsd = Math.max(0, (saved.alone || 0) - (saved.cost || 0))
  const savedPct = saved.alone > 0 && savedUsd > 0 ? Math.round((savedUsd / saved.alone) * 100) : 0
  const cacheShare = usage.input || usage.cache_read ? computeCacheHitRatio(usage.input, usage.cache_read) : null
  const cachePct = cacheShare !== null ? Math.round(cacheShare * 100) : null
  const totalTokens =
    (usage.input || 0) +
    (usage.output || 0) +
    (usage.cache_read || 0) +
    (usage.cache_write || 0) +
    (usage.reasoning || 0)
  const avgTtft = usage.timed && usage.timed > 0 ? (usage.ttft_ms || 0) / usage.timed : 0
  const decodeSpeed = formatDecodeSpeed(usage.decode_out, usage.decode_ms)

  const heroSparkValues = useMemo(
    () => (usage.series ?? []).slice(-12).map((b) => Math.max(0, Number(b.calls) || 0)),
    [usage.series]
  )

  const gatewayLabel = snapshot.gatewayPaused
    ? "网关已暂停"
    : snapshot.gatewayRunning
      ? "网关运行中"
      : "网关未知"
  const gatewayTint = snapshot.gatewayRunning && !snapshot.gatewayPaused ? SystemTint.good : SystemTint.warn
  const spendText = formatMoney(usage.cost, settings.currency, fxRate)
  const totalTokensText = formatTokensCompact(totalTokens)
  const cachePctText = cachePct !== null ? `${cachePct}%` : "—"
  const cacheTint =
    cachePct === null
      ? SystemTint.accent
      : cachePct >= 75
        ? SystemTint.good
        : cachePct >= 45
          ? SystemTint.accent
          : SystemTint.warn
  const hasLiveTraffic = snapshot.traffic.requests > 0 || snapshot.traffic.up > 0 || snapshot.traffic.down > 0

  return (
    <>
      {/* 1. 一屏总览主仪表舱（消耗 Token 首位 · 费用 · 缓存率 黄金三联 + 零桥接开销微脉冲柱图） */}
      <Section>
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={spendHeroGradient(savedUsd > 0, snapshot.gatewayPaused)} spacing={12}>
            <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
              <HStack spacing={6} alignment="center">
                <StatusDot color={gatewayTint} size={7} />
                <Text font={Type.caption} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                  {gatewayLabel}
                </Text>
                {hasLiveTraffic ? (
                  <Text font={9.5} fontWeight="semibold" foregroundStyle={SystemTint.accent} monospacedDigit={true} lineLimit={1}>
                    {snapshot.traffic.requests > 0
                      ? `· ${snapshot.traffic.requests} 并发`
                      : `· ↑${formatBytes(snapshot.traffic.up)} ↓${formatBytes(snapshot.traffic.down)}`}
                  </Text>
                ) : null}
              </HStack>
              <Spacer />
              <HStack spacing={6} alignment="center">
                <Text
                  font={10}
                  fontWeight="bold"
                  fontDesign="rounded"
                  monospacedDigit={true}
                  foregroundStyle={intel.gradeColor}
                  padding={{ horizontal: 6.5, vertical: 2.5 }}
                  background={<Capsule fill={intel.gradeColor} opacity={0.15} />}
                >
                  {`效能 ${intel.total} · ${intel.grade}`}
                </Text>
                <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                  {snapshot.isDemo ? "演示" : snapshot.detailsPending ? "同步中" : formatClockHHMM(fetchedAt)}
                </Text>
              </HStack>
            </HStack>

            <Picker
              title="统计周期"
              pickerStyle="segmented"
              value={settings.period}
              onChanged={(val: string) => {
                hapticSelection()
                runWithSpring(() => props.onChangePeriod(val as UsagePeriod), heroAnim)
              }}
            >
              <Text tag="today">今日</Text>
              <Text tag="7d">近 7 天</Text>
              <Text tag="30d">近 30 天</Text>
            </Picker>

            <Button
              buttonStyle="plain"
              matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-hero-analytics" } : undefined}
              action={() => {
                hapticLight()
                props.onOpenAnalyticsDetail("overview-hero-analytics")
              }}
            >
              <VStack spacing={11} frame={{ maxWidth: "infinity" }}>
                {/* 主视觉行：今日消耗 Token（首位） + 收发拆解 + 120Hz 微脉冲柱图 */}
                <HStack alignment="bottom" spacing={12} frame={{ maxWidth: "infinity" }}>
                  <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                    <HStack spacing={4} alignment="center">
                      <Text font={Type.caption} foregroundStyle="secondaryLabel">
                        {`${friendlyPeriodLabel(snapshot.period)}消耗 Token`}
                      </Text>
                      <Image systemName="chevron.right" font={9.5} foregroundStyle="tertiaryLabel" />
                    </HStack>
                    <Text
                      font={Type.hero}
                      fontWeight="bold"
                      fontDesign="rounded"
                      monospacedDigit={true}
                      foregroundStyle="label"
                      lineLimit={1}
                      minScaleFactor={0.72}
                      contentTransition={roll ? "numericText" : undefined}
                      animation={roll ? { animation: roll, value: totalTokensText } : undefined}
                    >
                      {totalTokensText}
                    </Text>
                    {totalTokens > 0 ? (
                      <StatusPill
                        label={`入 ${formatTokensCompact(usage.input || 0)} · 出 ${formatTokensCompact(usage.output || 0)}`}
                        color={SystemTint.accent}
                        icon="bolt.fill"
                      />
                    ) : (
                      <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                        {`${formatCount(usage.calls)} 次调用 · ${intel.headline}`}
                      </Text>
                    )}
                  </VStack>

                  {heroSparkValues.some((v) => v > 0) ? (
                    <HeroSparkBars values={heroSparkValues} positive={savedUsd > 0} width={100} height={46} />
                  ) : (
                    <ProgressRing
                      fraction={intel.total / 100}
                      size={48}
                      lineWidth={4.5}
                      color={intel.gradeColor}
                      glow={true}
                      delayMs={16}
                    >
                      <Text font={13} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} foregroundStyle="label">
                        {`${intel.total}`}
                      </Text>
                    </ProgressRing>
                  )}
                </HStack>

                {/* 核心三联玻璃遥测底座：今日费用 · 缓存率 · 调用次数 */}
                <HStack
                  alignment="center"
                  spacing={0}
                  padding={{ horizontal: 6, vertical: 9 }}
                  frame={{ maxWidth: "infinity" }}
                  background={<RoundedRectangle cornerRadius={Radius.inner} style="continuous" fill={SystemTint.badgeBg} opacity={0.55} />}
                >
                  <VStack alignment="center" spacing={2.5} frame={{ maxWidth: "infinity" }}>
                    <HStack spacing={3} alignment="center">
                      <Image
                        systemName={settings.currency === "USD" ? "dollarsign.circle.fill" : "yensign.circle.fill"}
                        font={9}
                        foregroundStyle={savedUsd > 0 ? SystemTint.good : SystemTint.accent}
                      />
                      <Text font={9.5} fontWeight="medium" foregroundStyle="secondaryLabel" lineLimit={1}>
                        {`${friendlyPeriodLabel(snapshot.period)}费用`}
                      </Text>
                    </HStack>
                    <Text
                      font={15}
                      fontWeight="bold"
                      fontDesign="rounded"
                      monospacedDigit={true}
                      foregroundStyle="label"
                      lineLimit={1}
                      minScaleFactor={0.78}
                      contentTransition={roll ? "numericText" : undefined}
                      animation={roll ? { animation: roll, value: spendText } : undefined}
                    >
                      {spendText}
                    </Text>
                    <Text
                      font={9}
                      fontWeight={savedUsd > 0 ? "semibold" : "regular"}
                      foregroundStyle={savedUsd > 0 ? SystemTint.good : "secondaryLabel"}
                      monospacedDigit={true}
                      lineLimit={1}
                    >
                      {savedUsd > 0
                        ? `已省 ${formatMoney(savedUsd, settings.currency, fxRate)}${savedPct > 0 ? `·${savedPct}%` : ""}`
                        : usage.calls > 0
                          ? `均 ${formatMoney(usage.cost / usage.calls, settings.currency, fxRate)}`
                          : "暂无消费"}
                    </Text>
                  </VStack>

                  <Hairline vertical={true} height={34} />

                  <VStack alignment="center" spacing={2.5} frame={{ maxWidth: "infinity" }}>
                    <HStack spacing={3} alignment="center">
                      <Image systemName="memorychip" font={9} foregroundStyle={cacheTint} />
                      <Text font={9.5} fontWeight="medium" foregroundStyle="secondaryLabel" lineLimit={1}>
                        缓存率
                      </Text>
                    </HStack>
                    <Text
                      font={15}
                      fontWeight="bold"
                      fontDesign="rounded"
                      monospacedDigit={true}
                      foregroundStyle={cacheTint}
                      lineLimit={1}
                      contentTransition={roll ? "numericText" : undefined}
                      animation={roll ? { animation: roll, value: cachePctText } : undefined}
                    >
                      {cachePctText}
                    </Text>
                    <VStack padding={{ horizontal: 12 }} frame={{ maxWidth: "infinity" }}>
                      <QuotaProgressBar
                        fraction={cacheShare ?? 0}
                        tint={cacheTint}
                        height={3}
                        delayMs={32}
                      />
                    </VStack>
                  </VStack>

                  <Hairline vertical={true} height={34} />

                  <VStack alignment="center" spacing={2.5} frame={{ maxWidth: "infinity" }}>
                    <HStack spacing={3} alignment="center">
                      <Image systemName="waveform.path.ecg" font={9} foregroundStyle={SystemTint.info} />
                      <Text font={9.5} fontWeight="medium" foregroundStyle="secondaryLabel" lineLimit={1}>
                        调用次数
                      </Text>
                    </HStack>
                    <Text
                      font={15}
                      fontWeight="bold"
                      fontDesign="rounded"
                      monospacedDigit={true}
                      foregroundStyle="label"
                      lineLimit={1}
                      minScaleFactor={0.78}
                      contentTransition={roll ? "numericText" : undefined}
                      animation={roll ? { animation: roll, value: `${usage.calls}` } : undefined}
                    >
                      {formatCount(usage.calls)}
                    </Text>
                    <Text font={9} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                      {avgTtft > 0 ? `首字 ${formatLatency(avgTtft)}` : `命中 ${formatTokensCompact(usage.cache_read || 0)}`}
                    </Text>
                  </VStack>
                </HStack>
              </VStack>
            </Button>

            {usage.errors > 0 ? (
              <VStack
                matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-error-trace" } : undefined}
              >
                <InlineBanner
                  tone="amber"
                  icon="exclamationmark.triangle.fill"
                  title={`${formatCount(usage.errors)} 次上游请求异常`}
                  message="缩放进入实时路由排查自动兜底"
                  actionLabel="查轨迹"
                  onAction={() => {
                    hapticLight()
                    props.onOpenLiveRoutingPortal("overview-error-trace")
                  }}
                />
              </VStack>
            ) : null}
          </HeroGlassCard>
        </VStack>

        {/* 2. 2×2 全量双向 Hero-Zoom Bento 矩阵（全部 4 个入口均有来有回） */}
        <VStack {...insetListRowProps()} padding={{ top: 10 }}>
          <LazyVGrid
            columns={[
              { size: { type: "flexible", min: 0 }, spacing: 10 },
              { size: { type: "flexible", min: 0 }, spacing: 10 },
            ]}
            spacing={10}
          >
            {/* Portal 1: 缓存与战报（Hero-Zoom 双向） */}
            <Button
              buttonStyle="plain"
              matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-analytics-tile" } : undefined}
              action={() => {
                hapticLight()
                props.onOpenAnalyticsDetail("overview-analytics-tile")
              }}
            >
              <SurfaceCard padding={13} spacing={8}>
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <Text font={Type.caption} fontWeight="semibold" foregroundStyle="secondaryLabel">
                    缓存与战报
                  </Text>
                  <Spacer />
                  <Image systemName="chevron.right" font={10} foregroundStyle="tertiaryLabel" />
                </HStack>
                <HStack alignment="center" spacing={9} frame={{ maxWidth: "infinity" }}>
                  <ProgressRing
                    fraction={cacheShare ?? intel.total / 100}
                    size={40}
                    lineWidth={4.5}
                    color={cacheShare !== null ? cacheTint : intel.gradeColor}
                    glow={true}
                    delayMs={16}
                  >
                    <Text font={10.5} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} foregroundStyle="label">
                      {cachePct !== null ? `${cachePct}%` : `${intel.total}`}
                    </Text>
                  </ProgressRing>
                  <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                    <Text font={Type.subhead} fontWeight="bold" foregroundStyle="label" monospacedDigit={true} lineLimit={1}>
                      {formatTokensCompact(usage.cache_read || 0)}
                    </Text>
                    <Text font={10} foregroundStyle="secondaryLabel" lineLimit={1}>
                      {`效能 ${intel.total} · 热力图`}
                    </Text>
                  </VStack>
                </HStack>
              </SurfaceCard>
            </Button>

            {/* Portal 2: 实时路由（Hero-Zoom 双向） */}
            <Button
              buttonStyle="plain"
              matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-live-routing" } : undefined}
              action={() => {
                hapticLight()
                props.onOpenLiveRoutingPortal("overview-live-routing")
              }}
            >
              <SurfaceCard padding={13} spacing={8}>
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <HStack spacing={4} alignment="center">
                    <StatusDot color={snapshot.traffic.requests > 0 ? SystemTint.good : SystemTint.accent} size={6} />
                    <Text font={Type.caption} fontWeight="semibold" foregroundStyle="secondaryLabel">
                      实时路由
                    </Text>
                  </HStack>
                  <Spacer />
                  <Image systemName="chevron.right" font={10} foregroundStyle="tertiaryLabel" />
                </HStack>
                <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                  <Text font={Type.metric} fontWeight="bold" fontDesign="rounded" foregroundStyle="label" monospacedDigit={true} lineLimit={1}>
                    {formatLatency(avgTtft)}
                  </Text>
                  <Text font={10} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                    {decodeSpeed !== "—" ? `${decodeSpeed} · ${formatCount(usage.calls)} 次` : `${formatCount(usage.calls)} 次调用`}
                  </Text>
                </VStack>
              </SurfaceCard>
            </Button>

            {/* Portal 3: 网关管控（Hero-Zoom 双向） */}
            <Button
              buttonStyle="plain"
              matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-control-tile" } : undefined}
              action={() => {
                hapticLight()
                props.onOpenControlPortal("overview-control-tile")
              }}
            >
              <SurfaceCard padding={13} spacing={7}>
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <HStack spacing={4} alignment="center">
                    <StatusDot color={snapshot.cooldowns.length > 0 ? SystemTint.warn : SystemTint.good} size={6} />
                    <Text font={Type.caption} fontWeight="semibold" foregroundStyle="secondaryLabel">
                      网关管控
                    </Text>
                  </HStack>
                  <Spacer />
                  <Image systemName="chevron.right" font={10} foregroundStyle="tertiaryLabel" />
                </HStack>
                <HStack alignment="firstTextBaseline" spacing={4}>
                  <Text
                    font={Type.metric}
                    fontWeight="bold"
                    fontDesign="rounded"
                    foregroundStyle={snapshot.cooldowns.length > 0 ? SystemTint.warn : SystemTint.good}
                    monospacedDigit={true}
                  >
                    {snapshot.cooldowns.length > 0 ? `${snapshot.cooldowns.length}` : `${snapshot.servedModelsCount || snapshot.agents.length}`}
                  </Text>
                  <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
                    {snapshot.cooldowns.length > 0 ? "路冷却中" : "项在线"}
                  </Text>
                </HStack>
              </SurfaceCard>
            </Button>

            {/* Portal 4: 健康体检（Hero-Zoom 双向） */}
            <Button
              buttonStyle="plain"
              matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-health-tile" } : undefined}
              action={() => {
                hapticLight()
                props.onOpenHealthPortal("overview-health-tile")
              }}
            >
              <SurfaceCard padding={13} spacing={7}>
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <HStack spacing={4} alignment="center">
                    <StatusDot color={attentionCount > 0 ? SystemTint.warn : SystemTint.accent} size={6} />
                    <Text font={Type.caption} fontWeight="semibold" foregroundStyle="secondaryLabel">
                      健康体检
                    </Text>
                  </HStack>
                  <Spacer />
                  <Image systemName="chevron.right" font={10} foregroundStyle="tertiaryLabel" />
                </HStack>
                <HStack alignment="firstTextBaseline" spacing={4}>
                  <Text font={Type.metric} fontWeight="bold" fontDesign="rounded" foregroundStyle={SystemTint.accent} monospacedDigit={true}>
                    {`${realQuotas.length}`}
                  </Text>
                  <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
                    {attentionCount > 0 ? `账号 · ${attentionCount} 预警` : "账号健康"}
                  </Text>
                </HStack>
              </SurfaceCard>
            </Button>
          </LazyVGrid>
        </VStack>
      </Section>

      {/* 3. 账号额度雷达（默认充足优先 + 二级自定义排序菜单 + 全部入口双向 Hero-Zoom） */}
      {realQuotas.length > 0 ? (
        <Section
          header={
            <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
              <Text>账号额度雷达</Text>
              <Spacer />
              <Menu
                label={
                  <HStack
                    spacing={3.5}
                    alignment="center"
                    padding={{ horizontal: 7, vertical: 2.5 }}
                    background={<Capsule fill={SystemTint.badgeBg} />}
                  >
                    <Image systemName="arrow.up.arrow.down" font={9} foregroundStyle="secondaryLabel" />
                    <Text font={Type.micro} fontWeight="medium" foregroundStyle="secondaryLabel">
                      {QUOTA_SORT_LABELS[settings.quotaSortMode]}
                    </Text>
                  </HStack>
                }
              >
                {SORT_OPTIONS.map((mode) => (
                  <Button
                    key={mode}
                    title={QUOTA_SORT_LABELS[mode]}
                    systemImage={settings.quotaSortMode === mode ? "checkmark" : undefined}
                    action={() => {
                      hapticSelection()
                      runWithSpring(() => props.onChangeQuotaSort(mode), heroAnim)
                    }}
                  />
                ))}
              </Menu>

              <Button
                buttonStyle="plain"
                matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-quotas-all" } : undefined}
                action={() => {
                  hapticLight()
                  props.onOpenQuotasPortal("overview-quotas-all")
                }}
              >
                <HStack spacing={3} alignment="center">
                  <Text font={Type.caption} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
                    {avgRemaining !== null ? `均余 ${avgRemaining}%` : "全部"}
                  </Text>
                  <Image systemName="chevron.right" font={10} foregroundStyle={SystemTint.accent} />
                </HStack>
              </Button>
            </HStack>
          }
        >
          <VStack {...insetListRowProps()}>
            <SurfaceCard spacing={8} padding={12}>
              <ScrollView axes="horizontal" scrollIndicator="hidden" frame={{ height: PLOT_HEIGHT + 56 }}>
                <LazyHStack alignment="bottom" spacing={6} animation={heroAnim ? { animation: heroAnim, value: `${settings.quotaSortMode}:${settings.period}` } : undefined}>
                  {realQuotas.map((quota, idx) => {
                    const pct = Math.round(quota.primaryWindow.remainingPercent)
                    const barColor = remainingQuotaColor(pct, quota.isExhausted)
                    const frac = quota.isExhausted || pct <= 0 ? 0.06 : Math.max(0.10, pct / 100)
                    const source = `overview-quota:${quota.key}`
                    return (
                      <Button
                        key={quota.key}
                        buttonStyle="plain"
                        matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: source } : undefined}
                        action={() => {
                          hapticLight()
                          props.onOpenQuotaDetail(quota, source)
                        }}
                      >
                        <VStack alignment="center" spacing={4} frame={{ width: BAR_COL_WIDTH }}>
                          <VStack alignment="center" spacing={2} frame={{ height: PLOT_HEIGHT + 16, alignment: "bottom" }}>
                            <Spacer minLength={0} />
                            <Text
                              font={10}
                              fontWeight="semibold"
                              fontDesign="rounded"
                              monospacedDigit={true}
                              foregroundStyle={pct <= 15 || quota.isExhausted ? barColor : "label"}
                              lineLimit={1}
                            >
                              {`${pct}%`}
                            </Text>
                            <AnimatedBarColumn
                              fraction={frac}
                              color={barColor}
                              width={24}
                              height={PLOT_HEIGHT}
                              delayMs={Math.min(112, idx * 16)}
                            />
                          </VStack>
                          <ProviderIcon id={quota.provider} icon={quota.icon} name={quota.name} size={24} />
                          <Text font={9.5} foregroundStyle="secondaryLabel" lineLimit={1}>
                            {quota.name}
                          </Text>
                        </VStack>
                      </Button>
                    )
                  })}
                </LazyHStack>
              </ScrollView>

              <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
                <Capsule fill="systemGray" frame={{ width: 8, height: 3.5 }} />
                <Text font={9.5} foregroundStyle="secondaryLabel">耗尽</Text>
                <Spacer />
                <Text font={9.5} foregroundStyle="secondaryLabel">告急</Text>
                <Capsule fill={{ colors: QUOTA_SCALE, startPoint: "leading", endPoint: "trailing" }} frame={{ width: 48, height: 3.5 }} />
                <Text font={9.5} foregroundStyle="secondaryLabel">充裕</Text>
              </HStack>
            </SurfaceCard>
          </VStack>
        </Section>
      ) : null}
    </>
  )
}
