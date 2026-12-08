import {
  AreaChart,
  BarChart,
  Button,
  Capsule,
  Chart,
  HStack,
  Image,
  LazyHStack,
  LazyVGrid,
  LineCategoryChart,
  LineChart,
  Picker,
  RoundedRectangle,
  RuleLineForLabelChart,
  ScrollView,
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
  MagpieSettings,
  NormalizedQuotaCard,
  RoutingSegmentId,
  UsagePeriod,
} from "../models/types"
import {
  computeCacheHitRatio,
  convertUsdAmount,
  formatClockHHMM,
  formatCount,
  formatDecodeSpeed,
  formatDisplayCurrency,
  formatLatency,
  formatMoney,
  formatTokensCompact,
  friendlyPeriodLabel,
  shortModelName,
} from "../utils/format"
import { hapticSelection, Motion, runWithSpring } from "../utils/motion"
import {
  HEATMAP_LEVELS,
  QUOTA_SCALE,
  remainingQuotaColor,
  spendHeroGradient,
  SystemTint,
  Type,
} from "../utils/theme"
import { ChartDates, InlineBanner, ProgressRing, QuotaProgressBar, StatusDot, StatusPill } from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
import { HeroGlassCard, insetListRowProps, SurfaceCard } from "./Surface"

const verticalAxis = { position: "leading", values: { type: "automatic", desiredCount: 3 }, tick: false } as const
const PLOT_HEIGHT = 78
const BAR_COL_WIDTH = 56

export function OverviewTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  onChangePeriod: (period: UsagePeriod) => void
  onOpenQuotas: () => void
  onOpenQuotaDetail: (quota: NormalizedQuotaCard, source: string) => void
  onOpenAnalyticsDetail: (source: string) => void
  onOpenRouting: (segment: RoutingSegmentId) => void
}) {
  const { snapshot, settings, zoomNamespace } = props
  const { usage, saved, fetchedAt, fxRate } = snapshot
  const roll = Motion.metricRoll()
  const fluid = Motion.fluidProgress()

  const realQuotas = useMemo(() => snapshot.quotas.filter((q) => q.hasRealWindows), [snapshot.quotas])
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
  const avgTtft = usage.timed && usage.timed > 0 ? (usage.ttft_ms || 0) / usage.timed : 0
  const decodeSpeed = formatDecodeSpeed(usage.decode_out, usage.decode_ms)

  // Embedded hero sparkline data (compact last 16 buckets)
  const heroSparkline = useMemo(() => {
    const pts = (usage.series ?? []).slice(-16)
    return pts.map((b, i) => ({
      label: b.label || String(i),
      value: Math.max(0, Number(b.calls) || 0),
    }))
  }, [usage.series])

  const gatewayLabel = snapshot.gatewayPaused
    ? "网关已暂停转发"
    : snapshot.gatewayRunning
      ? "网关运行中"
      : "网关状态未知"
  const gatewayTint = snapshot.gatewayRunning && !snapshot.gatewayPaused ? SystemTint.good : SystemTint.warn
  const spendText = formatMoney(usage.cost, settings.currency, fxRate)

  return (
    <>
      {/* 1. 液态玻璃消费与省钱主仪表盘（内嵌微型脉冲趋势图） */}
      <Section>
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={spendHeroGradient(savedUsd > 0, snapshot.gatewayPaused)} spacing={13}>
            <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
              <HStack spacing={6} alignment="center">
                <StatusDot color={gatewayTint} size={7} />
                <Text font={Type.caption} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                  {gatewayLabel}
                </Text>
                {snapshot.traffic.requests > 0 ? (
                  <Text font={Type.micro} foregroundStyle={SystemTint.accent} monospacedDigit={true} lineLimit={1}>
                    {`· ${snapshot.traffic.requests} 进行中`}
                  </Text>
                ) : null}
              </HStack>
              <Spacer />
              <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                {snapshot.isDemo ? "演示数据" : `更新于 ${formatClockHHMM(fetchedAt)}`}
              </Text>
            </HStack>

            <Picker
              title="统计周期"
              pickerStyle="segmented"
              value={settings.period}
              onChanged={(val: string) => {
                hapticSelection()
                runWithSpring(() => props.onChangePeriod(val as UsagePeriod), Motion.heroSpring())
              }}
            >
              <Text tag="today">今日</Text>
              <Text tag="7d">近 7 天</Text>
              <Text tag="30d">近 30 天</Text>
            </Picker>

            <HStack alignment="bottom" spacing={12} frame={{ maxWidth: "infinity" }}>
              <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text font={Type.caption} foregroundStyle="secondaryLabel">
                  {`${friendlyPeriodLabel(snapshot.period)}路由实花`}
                </Text>
                <Text
                  font={Type.hero}
                  fontWeight="bold"
                  fontDesign="rounded"
                  monospacedDigit={true}
                  foregroundStyle="label"
                  lineLimit={1}
                  minScaleFactor={0.72}
                  contentTransition={roll ? "numericText" : undefined}
                  animation={roll ? { animation: roll, value: spendText } : undefined}
                >
                  {spendText}
                </Text>
                {savedUsd > 0 ? (
                  <StatusPill
                    label={`已省 ${formatMoney(savedUsd, settings.currency, fxRate)}${savedPct > 0 ? ` · ${savedPct}%` : ""}`}
                    color={SystemTint.good}
                    icon="sparkles"
                  />
                ) : (
                  <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                    {`${formatCount(usage.calls)} 次调用`}
                  </Text>
                )}
              </VStack>

              {/* 内嵌迷你脉冲曲线图 */}
              {heroSparkline.length >= 3 ? (
                <Chart frame={{ width: 112, height: 56 }} chartLegend="hidden" chartXAxis="hidden" chartYAxis="hidden">
                  <AreaChart
                    marks={heroSparkline.map((pt) => ({
                      label: pt.label,
                      value: pt.value,
                      interpolationMethod: "monotone",
                      foregroundStyle: savedUsd > 0 ? "rgba(52,199,89,0.22)" : "rgba(88,86,214,0.22)",
                    }))}
                  />
                  <LineChart
                    marks={heroSparkline.map((pt) => ({
                      label: pt.label,
                      value: pt.value,
                      interpolationMethod: "monotone",
                      foregroundStyle: savedUsd > 0 ? SystemTint.good : SystemTint.accent,
                      lineStyle: { lineWidth: 2, lineCap: "round" },
                    }))}
                  />
                </Chart>
              ) : null}
            </HStack>

            {usage.errors > 0 ? (
              <InlineBanner
                tone="amber"
                icon="exclamationmark.triangle.fill"
                title={`${formatCount(usage.errors)} 次上游请求异常`}
                message="点击排查路由轨迹与自动兜底详情"
                actionLabel="查轨迹"
                onAction={() => props.onOpenRouting("trace")}
              />
            ) : null}
          </HeroGlassCard>
        </VStack>

        {/* 2. 非对称双栏 Bento 遥测卡 */}
        <VStack {...insetListRowProps()} padding={{ top: 10 }}>
          <LazyVGrid
            columns={[
              { size: { type: "flexible", min: 0 }, spacing: 10 },
              { size: { type: "flexible", min: 0 }, spacing: 10 },
            ]}
            spacing={10}
          >
            {/* 左卡：缓存效率与环形仪 */}
            <SurfaceCard padding={13} spacing={8}>
              <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                <Text font={Type.caption} fontWeight="semibold" foregroundStyle="secondaryLabel">
                  缓存效率
                </Text>
                <Spacer />
                <Image systemName="bolt.horizontal.circle.fill" font={13} foregroundStyle={SystemTint.accent} />
              </HStack>
              <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
                <ProgressRing
                  fraction={cacheShare ?? 0}
                  size={44}
                  lineWidth={5}
                  color={SystemTint.accent}
                >
                  <Text
                    font={11.5}
                    fontWeight="bold"
                    fontDesign="rounded"
                    monospacedDigit={true}
                    contentTransition={roll ? "numericText" : undefined}
                    animation={roll ? { animation: roll, value: cacheShare ?? 0 } : undefined}
                  >
                    {cacheShare === null ? "—" : `${Math.round(cacheShare * 100)}%`}
                  </Text>
                </ProgressRing>
                <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                  <Text font={Type.subhead} fontWeight="semibold" monospacedDigit={true} lineLimit={1}>
                    {formatTokensCompact(usage.cache_read || 0)}
                  </Text>
                  <Text font={10.5} foregroundStyle="secondaryLabel" lineLimit={1}>
                    命中缓存 Token
                  </Text>
                </VStack>
              </HStack>
            </SurfaceCard>

            {/* 右卡：首字响应与吞吐速率 */}
            <SurfaceCard padding={13} spacing={8}>
              <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                <Text font={Type.caption} fontWeight="semibold" foregroundStyle="secondaryLabel">
                  响应与吞吐
                </Text>
                <Spacer />
                <Image systemName="gauge.with.dots.needle.67percent" font={13} foregroundStyle={SystemTint.good} />
              </HStack>
              <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text
                  font={Type.metric}
                  fontWeight="bold"
                  fontDesign="rounded"
                  monospacedDigit={true}
                  lineLimit={1}
                  contentTransition={roll ? "numericText" : undefined}
                  animation={roll ? { animation: roll, value: avgTtft } : undefined}
                >
                  {formatLatency(avgTtft)}
                </Text>
                <Text font={10.5} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                  {decodeSpeed !== "—" ? `解码 ${decodeSpeed} · ${formatCount(usage.calls)} 次` : `共 ${formatCount(usage.calls)} 次请求`}
                </Text>
              </VStack>
            </SurfaceCard>
          </LazyVGrid>
        </VStack>

        {/* 快捷进入二级网关管控 */}
        <Button buttonStyle="plain" action={() => props.onOpenRouting("control")}>
          <HStack spacing={8} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <Image systemName="slider.horizontal.3" font={14} foregroundStyle={SystemTint.accent} />
            <Text font={Type.body} foregroundStyle="label">
              网关与 Agent 远程管控
            </Text>
            <Spacer />
            {snapshot.cooldowns.length > 0 ? (
              <StatusPill label={`${snapshot.cooldowns.length} 路冷却`} color={SystemTint.warn} />
            ) : (
              <Text font={Type.caption} foregroundStyle="secondaryLabel">
                {`${snapshot.servedModelsCount || snapshot.agents.length} 项在线`}
              </Text>
            )}
            <Image systemName="chevron.right" font={11} foregroundStyle="secondaryLabel" />
          </HStack>
        </Button>
      </Section>

      {/* 3. 横向额度雷达条（弹簧缩放动画 + Hero Zoom 进入二级详情页） */}
      {realQuotas.length > 0 ? (
        <Section
          header={
            <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
              <Text>账号额度雷达</Text>
              <Spacer />
              <Button buttonStyle="plain" action={props.onOpenQuotas}>
                <HStack spacing={3} alignment="center">
                  <Text font={Type.caption} foregroundStyle={SystemTint.accent}>
                    {avgRemaining !== null ? `均余 ${avgRemaining}%` : "全部额度"}
                  </Text>
                  <Image systemName="chevron.right" font={10} foregroundStyle={SystemTint.accent} />
                </HStack>
              </Button>
            </HStack>
          }
        >
          <VStack {...insetListRowProps()}>
            <SurfaceCard spacing={10} padding={14}>
              <Text font={Type.caption} foregroundStyle="secondaryLabel">
                {attentionCount > 0 ? `${attentionCount} 个账号余量 ≤ 40%，轻点柱条缩放查看详情` : `${realQuotas.length} 个账号余量健康，轻点柱条缩放查看详情`}
              </Text>

              <ScrollView axes="horizontal" scrollIndicator="hidden" frame={{ height: PLOT_HEIGHT + 60 }}>
                <LazyHStack alignment="bottom" spacing={6}>
                  {realQuotas.map((quota) => {
                    const pct = Math.round(quota.primaryWindow.remainingPercent)
                    const barColor = remainingQuotaColor(pct, quota.isExhausted)
                    const frac = quota.isExhausted || pct <= 0 ? 0.06 : Math.max(0.10, pct / 100)
                    const source = `overview-quota:${quota.key}`
                    return (
                      <Button
                        key={quota.key}
                        buttonStyle="plain"
                        matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: source } : undefined}
                        action={() => props.onOpenQuotaDetail(quota, source)}
                      >
                        <VStack alignment="center" spacing={5} frame={{ width: BAR_COL_WIDTH }}>
                          <VStack alignment="center" spacing={3} frame={{ height: PLOT_HEIGHT + 18, alignment: "bottom" }}>
                            <Spacer minLength={0} />
                            <Text
                              font={10.5}
                              fontWeight="semibold"
                              fontDesign="rounded"
                              monospacedDigit={true}
                              foregroundStyle={pct <= 15 || quota.isExhausted ? barColor : "label"}
                              lineLimit={1}
                              contentTransition={roll ? "numericText" : undefined}
                              animation={roll ? { animation: roll, value: pct } : undefined}
                            >
                              {`${pct}%`}
                            </Text>
                            <RoundedRectangle
                              cornerRadius={6}
                              style="continuous"
                              fill={barColor}
                              frame={{ width: 26, height: PLOT_HEIGHT }}
                              scaleEffect={{ x: 1, y: frac, anchor: "bottom" }}
                              animation={fluid ? { animation: fluid, value: frac } : undefined}
                            />
                          </VStack>
                          <ProviderIcon id={quota.provider} icon={quota.icon} name={quota.name} size={26} />
                          <Text font={10} foregroundStyle="secondaryLabel" lineLimit={1}>
                            {quota.name}
                          </Text>
                        </VStack>
                      </Button>
                    )
                  })}
                </LazyHStack>
              </ScrollView>

              <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
                <Capsule fill="systemGray" frame={{ width: 8, height: 4 }} />
                <Text font={10} foregroundStyle="secondaryLabel">耗尽</Text>
                <Spacer />
                <Text font={10} foregroundStyle="secondaryLabel">告急</Text>
                <Capsule fill={{ colors: QUOTA_SCALE, startPoint: "leading", endPoint: "trailing" }} frame={{ width: 52, height: 4 }} />
                <Text font={10} foregroundStyle="secondaryLabel">充裕</Text>
              </HStack>
            </SurfaceCard>
          </VStack>
        </Section>
      ) : null}

      {/* 4. 用量与省钱交互趋势图 + 二级深度分析入口 */}
      <Section
        header={
          <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
            <Text>趋势与模型分析</Text>
            <Spacer />
            <Button
              buttonStyle="plain"
              matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-analytics-entry" } : undefined}
              action={() => props.onOpenAnalyticsDetail("overview-analytics-entry")}
            >
              <HStack spacing={3} alignment="center">
                <Text font={Type.caption} foregroundStyle={SystemTint.accent}>
                  深度战报
                </Text>
                <Image systemName="chevron.right" font={10} foregroundStyle={SystemTint.accent} />
              </HStack>
            </Button>
          </HStack>
        }
      >
        <VStack {...insetListRowProps()}>
          <UsageTrendCard snapshot={snapshot} settings={settings} />
        </VStack>
      </Section>

      {/* 5. Top 模型分布（带展开明细与深度分析跳转） */}
      {usage.models?.length ? (
        <Section header={<Text>主力模型占比</Text>}>
          <VStack {...insetListRowProps()}>
            <TopModelsCard
              snapshot={snapshot}
              settings={settings}
              zoomNamespace={zoomNamespace}
              onOpenDetail={() => props.onOpenAnalyticsDetail("overview-models-entry")}
            />
          </VStack>
        </Section>
      ) : null}

      {/* 6. 轻量级历史活跃度热力图 */}
      {snapshot.heatmap.length > 0 ? (
        <Section header={<Text>历史活跃度</Text>}>
          <VStack {...insetListRowProps()}>
            <CompactHeatmapCard days={snapshot.heatmap} />
          </VStack>
        </Section>
      ) : null}
    </>
  )
}

function UsageTrendCard({ snapshot, settings }: { snapshot: DashboardSnapshot; settings: MagpieSettings }) {
  const [mode, setMode] = useState<"calls" | "cost">("calls")
  const [cursor, setCursor] = useState<{ chart: string; label: string } | null>(null)
  const chartKey = `${mode}:${snapshot.period}`
  const selection = cursor?.chart === chartKey ? cursor.label : null

  const calls = useMemo(
    () =>
      (snapshot.usage.series ?? []).slice(-96).map((item, idx) => ({
        label: item.label || String(idx + 1),
        value: Math.max(0, Number(item.calls) || 0),
        cornerRadius: 3,
        foregroundStyle: SystemTint.accent,
      })),
    [snapshot.usage.series]
  )

  const costs = useMemo(
    () =>
      (snapshot.saved.days ?? []).slice(-31).flatMap(({ day, cost, alone }) => [
        {
          label: day.slice(5),
          category: "路由实花",
          value: convertUsdAmount(cost, settings.currency, snapshot.fxRate),
          foregroundStyle: SystemTint.accent,
          interpolationMethod: "monotone" as const,
          lineStyle: { lineWidth: 2.5 },
        },
        {
          label: day.slice(5),
          category: "单跑估算",
          value: convertUsdAmount(alone, settings.currency, snapshot.fxRate),
          foregroundStyle: "systemGray" as const,
          interpolationMethod: "monotone" as const,
          lineStyle: { lineWidth: 1.5, dash: [4, 3] },
        },
      ]),
    [snapshot.saved.days, settings.currency, snapshot.fxRate]
  )

  const selectedCall = selection && mode === "calls" ? calls.find((p) => p.label === selection) : undefined
  const selectedCost = selection && mode === "cost" ? costs.find((p) => p.label === selection && p.category === "路由实花") : undefined
  const selectedAlone = selectedCost ? costs.find((p) => p.label === selectedCost.label && p.category === "单跑估算") : undefined

  const chartSelection = {
    value: selection,
    valueType: "string" as const,
    onChanged: (next: string | number | null) =>
      setCursor((prev) => {
        if (next == null) return prev?.chart === chartKey ? null : prev
        const label = String(next)
        return prev?.chart === chartKey && prev.label === label ? prev : { chart: chartKey, label }
      }),
  }

  const hasChart = mode === "calls" ? calls.length >= 2 : costs.length >= 4

  return (
    <SurfaceCard spacing={10}>
      <Picker
        title="图表模式"
        pickerStyle="segmented"
        value={mode}
        onChanged={(next: string) => {
          hapticSelection()
          runWithSpring(() => {
            setCursor(null)
            setMode(next as "calls" | "cost")
          }, Motion.heroSpring())
        }}
      >
        <Text tag="calls">请求趋势</Text>
        <Text tag="cost">实花 vs 单跑</Text>
      </Picker>

      <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1} minScaleFactor={0.78}>
        {mode === "calls"
          ? selectedCall
            ? `${selectedCall.label} · ${formatCount(selectedCall.value)} 次请求`
            : "横向拖动图表查看各时段请求量"
          : selectedCost && selectedAlone
            ? `${selectedCost.label} · 实花 ${formatDisplayCurrency(selectedCost.value, settings.currency)} · 单跑 ${formatDisplayCurrency(selectedAlone.value, settings.currency)}`
            : "实线：路由实花（靛蓝） · 虚线：单跑估算（灰）"}
      </Text>

      {hasChart ? (
        mode === "calls" ? (
          <Chart frame={{ height: 152 }} chartLegend="hidden" chartXAxis="hidden" chartYAxis={verticalAxis} chartXSelection={chartSelection}>
            <BarChart marks={calls} />
            {selectedCall ? <RuleLineForLabelChart marks={[{ label: selectedCall.label, foregroundStyle: SystemTint.hairline }]} /> : null}
          </Chart>
        ) : (
          <Chart frame={{ height: 152 }} chartLegend="hidden" chartXAxis="hidden" chartYAxis={verticalAxis} chartXSelection={chartSelection}>
            <LineCategoryChart marks={costs} />
            {selectedCost ? <RuleLineForLabelChart marks={[{ label: selectedCost.label, foregroundStyle: SystemTint.hairline }]} /> : null}
          </Chart>
        )
      ) : (
        <Text font={Type.subhead} foregroundStyle="secondaryLabel" frame={{ maxWidth: "infinity", height: 120 }}>
          {snapshot.detailsPending ? "正在同步趋势数据..." : "当前时段样本不足"}
        </Text>
      )}

      {hasChart ? <ChartDates labels={(mode === "calls" ? calls : costs).map((p) => p.label)} /> : null}
    </SurfaceCard>
  )
}

function TopModelsCard(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  onOpenDetail: () => void
}) {
  const { snapshot, settings, zoomNamespace } = props
  const [metric, setMetric] = useState<"calls" | "cost">("calls")
  const total = metric === "calls" ? snapshot.usage.calls : snapshot.usage.cost

  const rows = useMemo(
    () =>
      (snapshot.usage.models ?? [])
        .filter((m) => typeof m.id === "string" && Number.isFinite(m[metric]) && (m[metric] ?? 0) > 0)
        .map((m) => ({ model: m, value: m[metric] ?? 0 }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 4),
    [snapshot.usage.models, metric]
  )

  return (
    <SurfaceCard spacing={12}>
      <Picker
        title="排序维度"
        pickerStyle="segmented"
        value={metric}
        onChanged={(next: string) => {
          hapticSelection()
          runWithSpring(() => setMetric(next as "calls" | "cost"), Motion.disclosure())
        }}
      >
        <Text tag="calls">按请求量</Text>
        <Text tag="cost">按费用</Text>
      </Picker>

      {total > 0 && rows.length > 0 ? (
        <VStack spacing={11} frame={{ maxWidth: "infinity" }}>
          {rows.map(({ model, value }, idx) => {
            const share = Math.min(1, value / total)
            const name = model.name || shortModelName(model.model || model.id)
            const valueText =
              metric === "calls"
                ? `${formatCount(value)} 次`
                : formatMoney(value, settings.currency, snapshot.fxRate)
            return (
              <VStack key={`${model.provider ?? ""}:${model.id}:${idx}`} spacing={5} frame={{ maxWidth: "infinity" }}>
                <HStack spacing={8} alignment="center">
                  <ProviderIcon id={model.provider} icon={snapshot.iconMap[model.provider ?? ""]} name={name} size={24} />
                  <Text font={Type.subhead} fontWeight="medium" foregroundStyle="label" lineLimit={1}>
                    {name}
                  </Text>
                  <Spacer />
                  <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                    {`${valueText} · ${Math.round(share * 100)}%`}
                  </Text>
                </HStack>
                <QuotaProgressBar fraction={share} tint={SystemTint.accent} />
              </VStack>
            )
          })}

          <Button
            buttonStyle="plain"
            matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "overview-models-entry" } : undefined}
            action={props.onOpenDetail}
          >
            <HStack alignment="center" padding={{ top: 4 }} frame={{ maxWidth: "infinity" }}>
              <Text font={Type.caption} fontWeight="medium" foregroundStyle={SystemTint.accent}>
                查看完整模型与路由省钱战报
              </Text>
              <Spacer />
              <Image systemName="chevron.right" font={10} foregroundStyle={SystemTint.accent} />
            </HStack>
          </Button>
        </VStack>
      ) : (
        <Text font={Type.caption} foregroundStyle="secondaryLabel">
          暂无模型分布数据
        </Text>
      )}
    </SurfaceCard>
  )
}

function CompactHeatmapCard({ days }: { days: DashboardSnapshot["heatmap"] }) {
  const { grid, activeDays, peakCalls, totalCalls } = useMemo(() => {
    const recent = days.slice(-78)
    let peak = 0
    let active = 0
    let total = 0
    for (const d of recent) {
      const c = Math.max(0, Number(d?.calls) || 0)
      if (c > 0) active++
      if (c > peak) peak = c
      total += c
    }
    const safePeak = Math.max(1, peak)
    const pad = 78 - recent.length
    const rows = Array.from({ length: 6 }, (_, r) =>
      Array.from({ length: 13 }, (_, c) => {
        const item = recent[c * 6 + r - pad]
        const val = Math.max(0, Number(item?.calls) || 0)
        return val ? Math.min(4, Math.ceil(4 * Math.sqrt(val / safePeak))) : 0
      })
    )
    return { grid: rows, activeDays: active, peakCalls: peak, totalCalls: total }
  }, [days])

  return (
    <SurfaceCard spacing={8}>
      <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
        <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true}>
          {`近 ${Math.min(78, days.length)} 天活跃 ${activeDays} 天 · 累计 ${formatCount(totalCalls)} 次`}
        </Text>
        <Spacer />
        <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true}>
          {`峰值 ${formatCount(peakCalls)}`}
        </Text>
      </HStack>

      <VStack spacing={4} frame={{ maxWidth: "infinity" }}>
        {grid.map((row, rIdx) => (
          <HStack key={rIdx} spacing={4} frame={{ maxWidth: "infinity" }}>
            {row.map((level, cIdx) => (
              <RoundedRectangle
                key={cIdx}
                cornerRadius={3}
                style="continuous"
                fill={HEATMAP_LEVELS[level]}
                frame={{ maxWidth: "infinity", height: 13 }}
              />
            ))}
          </HStack>
        ))}
      </VStack>
    </SurfaceCard>
  )
}
