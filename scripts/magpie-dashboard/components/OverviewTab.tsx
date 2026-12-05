import {
  AreaChart,
  Button,
  Capsule,
  Chart,
  Circle,
  GeometryReader,
  HStack,
  Image,
  LineCategoryChart,
  LineChart,
  RoundedRectangle,
  RuleLineForLabelChart,
  Spacer,
  Text,
  useMemo,
  useState,
  VStack,
  ZStack,
} from "scripting"
import type {
  DashboardSnapshot,
  MagpieSettings,
  UsagePeriod,
} from "../models/types"
import {
  computeCacheHitRatio,
  formatBytes,
  formatCount,
  formatDecodeSpeed,
  formatLatency,
  formatMoney,
  formatTokensCompact,
  friendlyPeriodLabel,
  paceDescriptor,
  relativeTimeText,
  shortModelName,
} from "../utils/format"
import { hapticLight, Motion, runWithSpring } from "../utils/motion"
import { getTheme, providerSymbol, Space, Type } from "../utils/theme"
import { StatusDot, StatusPill } from "./Badges"
import { FluidBar } from "./FluidBar"
import { GlassCard, Hairline } from "./GlassSurface"
import { SegmentedControl } from "./SegmentedControl"
import { InlineBanner, QuietEmptyState } from "./States"

type ChartMode = "rhythm" | "savings"

export function OverviewTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  busyAction: string | null
  onChangePeriod: (period: UsagePeriod) => void
  onToggleGatewayPause: (pause: boolean) => void
  onOpenControlTab: () => void
  onOpenTraceTab: () => void
  onRefresh: () => void
}) {
  const { snapshot, settings } = props
  const theme = getTheme(settings.palette)
  const [chartMode, setChartMode] = useState<ChartMode>("rhythm")
  const [selectedRhythmLabel, setSelectedRhythmLabel] = useState<string | null>(null)

  const usage = snapshot.usage
  const calls = Number(usage.calls || 0)
  const errors = Number(usage.errors || 0)
  const retried = Number(usage.retried || 0)
  const costUsd = Number(usage.cost || 0)
  const savedUsd = Math.max(0, Number(snapshot.saved.alone || 0) - Number(snapshot.saved.cost || 0))
  const savedRatio =
    snapshot.saved.alone && snapshot.saved.alone > 0
      ? Math.min(0.99, Math.max(0, savedUsd / snapshot.saved.alone))
      : 0

  const cacheRatio = computeCacheHitRatio(usage.input, usage.cache_read)
  const avgTtftMs =
    usage.timed && usage.timed > 0 && usage.ttft_ms ? usage.ttft_ms / usage.timed : 0
  const pace = paceDescriptor(avgTtftMs)
  const decodeSpeed = formatDecodeSpeed(usage.decode_out, usage.decode_ms)
  const activeRequests = Number(snapshot.traffic.requests || 0)

  // Downsample series gently so x-axis labels stay airy and never collide
  const rhythmPoints = useMemo(() => {
    const raw = Array.isArray(usage.series) ? usage.series : []
    return raw.map((b, idx) => ({
      label: b.label || `${idx + 1}`,
      calls: Number(b.calls || 0),
      cost: Number(b.cost || 0),
    }))
  }, [usage.series])

  const selectedRhythmPoint = useMemo(() => {
    if (!selectedRhythmLabel) return null
    return rhythmPoints.find((p) => p.label === selectedRhythmLabel) || null
  }, [rhythmPoints, selectedRhythmLabel])

  const savingsPoints = useMemo(() => {
    const days = Array.isArray(snapshot.saved.days) ? snapshot.saved.days : []
    const marks: Array<{ label: string; value: number; category: string }> = []
    for (const d of days) {
      const lbl = (d.day || "").replace(/^\d{4}-/, "")
      const aloneVal = settings.currency === "CNY" ? Number(d.alone || 0) * snapshot.fxRate : Number(d.alone || 0)
      const costVal = settings.currency === "CNY" ? Number(d.cost || 0) * snapshot.fxRate : Number(d.cost || 0)
      marks.push({ label: lbl, value: Number(aloneVal.toFixed(2)), category: "单跑主力" })
      marks.push({ label: lbl, value: Number(costVal.toFixed(2)), category: "智能路由" })
    }
    return marks
  }, [snapshot.saved.days, settings.currency, snapshot.fxRate])

  // Build balanced 13 columns x 6 rows (78 days) heatmap grid
  const heatmapGrid = useMemo(() => {
    const days = snapshot.heatmap.slice(-78)
    const padded =
      days.length < 78
        ? [
            ...Array.from({ length: 78 - days.length }, (_, i) => ({
              date: `pad-${i}`,
              calls: 0,
              tokens: 0,
              cost: 0,
            })),
            ...days,
          ]
        : days
    const maxCalls = Math.max(1, ...padded.map((d) => Number(d.calls || 0)))
    const totalCalls78 = padded.reduce((acc, d) => acc + Number(d.calls || 0), 0)
    const cols: Array<Array<{ key: string; level: 0 | 1 | 2 | 3 | 4 }>> = []
    for (let c = 0; c < 13; c++) {
      const col: Array<{ key: string; level: 0 | 1 | 2 | 3 | 4 }> = []
      for (let r = 0; r < 6; r++) {
        const item = padded[c * 6 + r]
        const v = Number(item?.calls || 0)
        let level: 0 | 1 | 2 | 3 | 4 = 0
        if (v > 0) {
          const ratio = v / maxCalls
          if (ratio >= 0.72) level = 4
          else if (ratio >= 0.44) level = 3
          else if (ratio >= 0.18) level = 2
          else level = 1
        }
        col.push({ key: item?.date || `${c}-${r}`, level })
      }
      cols.push(col)
    }
    return { cols, totalCalls78 }
  }, [snapshot.heatmap])

  const topModels = useMemo(() => {
    const list = Array.isArray(usage.models) ? usage.models : []
    return [...list]
      .sort((a, b) => Number(b.calls || 0) - Number(a.calls || 0))
      .slice(0, 4)
  }, [usage.models])
  const topModelMaxCalls = Math.max(1, ...topModels.map((m) => Number(m.calls || 0)))

  const pulseColor = snapshot.gatewayPaused
    ? theme.amber
    : activeRequests > 0
    ? theme.sage
    : theme.accent

  const pulseTitle = snapshot.gatewayPaused
    ? "网关已暂停转发"
    : activeRequests > 0
    ? `网关在线 · ${activeRequests} 条请求流动中`
    : `网关运行平稳 · 已接入 ${snapshot.servedModelsCount || 0} 个模型`

  const paceColor =
    pace.tone === "sage" ? theme.sage : pace.tone === "amber" ? theme.amber : theme.accent

  return (
    <VStack alignment="leading" spacing={Space.sectionGap} frame={{ maxWidth: "infinity" }}>
      {/* 1. 安静的网关脉搏状态条 */}
      <GlassCard paletteId={settings.palette} padding={{ horizontal: 14, vertical: 11 }} radius={18} spacing={0}>
        <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
          <StatusDot
            color={pulseColor}
            size={8}
            breathing={!snapshot.gatewayPaused && activeRequests > 0}
          />
          <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity" }}>
            <Text
              font={Type.subhead}
              fontWeight="semibold"
              foregroundStyle={theme.inkPrimary}
              lineLimit={1}
            >
              {pulseTitle}
            </Text>
            <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineLimit={1}>
              {snapshot.isDemo ? "演示数据 · " : ""}
              {`更新于 ${relativeTimeText(snapshot.fetchedAt)} · 流量 ↑${formatBytes(snapshot.traffic.up)} ↓${formatBytes(snapshot.traffic.down)}`}
            </Text>
          </VStack>
          <Button
            buttonStyle="plain"
            disabled={props.busyAction === "gateway-pause"}
            fixedSize={{ horizontal: true, vertical: false }}
            layoutPriority={1}
            action={() => {
              hapticLight()
              props.onToggleGatewayPause(!snapshot.gatewayPaused)
            }}
          >
            <HStack
              spacing={4.5}
              alignment="center"
              padding={{ horizontal: 10, vertical: 6 }}
              background={
                <Capsule fill={snapshot.gatewayPaused ? theme.sageSoft : theme.track} />
              }
            >
              <Image
                systemName={snapshot.gatewayPaused ? "play.fill" : "pause.fill"}
                font={10}
                foregroundStyle={snapshot.gatewayPaused ? theme.sage : theme.inkSecondary}
              />
              <Text
                font={Type.caption}
                fontWeight="semibold"
                foregroundStyle={snapshot.gatewayPaused ? theme.sage : theme.inkSecondary}
                lineLimit={1}
              >
                {snapshot.gatewayPaused ? "恢复" : "暂停"}
              </Text>
            </HStack>
          </Button>
        </HStack>
      </GlassCard>

      {/* 2. 条件式异常提醒（健康时完全隐藏，零视觉噪音） */}
      {snapshot.gatewayPaused ? (
        <InlineBanner
          icon="pause.circle.fill"
          title="网关处于暂停状态"
          message="已接入的 Agent 当前不会通过 Magpie 转发请求，随时可一键恢复。"
          tone="amber"
          paletteId={settings.palette}
          actionLabel="立即恢复"
          onAction={() => props.onToggleGatewayPause(false)}
        />
      ) : null}

      {snapshot.cooldowns.length > 0 ? (
        <InlineBanner
          icon="snowflake"
          title={`${snapshot.cooldowns.length} 个通道正在冷却`}
          message="网关已自动绕过限流通道，如确认额度已恢复可前往管控页提前放行。"
          tone="amber"
          paletteId={settings.palette}
          actionLabel="去处理"
          onAction={props.onOpenControlTab}
        />
      ) : null}

      {errors > 0 || retried > 0 ? (
        <InlineBanner
          icon="arrow.triangle.branch"
          title={
            retried > 0
              ? `${friendlyPeriodLabel(settings.period)}自动救场 ${retried} 次`
              : `${friendlyPeriodLabel(settings.period)}记录到 ${errors} 次异常`
          }
          message={
            errors > 0
              ? `共 ${formatCount(calls)} 次请求，失败 ${errors} 次，已自动切线 ${retried} 次。`
              : "上游偶发波动已被路由组自动兜底切线，未中断工作流。"
          }
          tone={errors > 5 ? "coral" : "accent"}
          paletteId={settings.palette}
          actionLabel="看轨迹"
          onAction={props.onOpenTraceTab}
        />
      ) : null}

      {/* 3. 核心花费与效率主卡 */}
      <GlassCard paletteId={settings.palette} padding={Space.heroPad} spacing={14}>
        <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
          <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary} lineLimit={1}>
              花费与效率
            </Text>
            <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true} lineLimit={1}>
              {`${friendlyPeriodLabel(settings.period)}共 ${formatCount(calls)} 次请求`}
            </Text>
          </VStack>
          <SegmentedControl<UsagePeriod>
            size="compact"
            paletteId={settings.palette}
            value={settings.period}
            onChange={props.onChangePeriod}
            options={[
              { value: "today", label: "今日" },
              { value: "7d", label: "7天" },
              { value: "30d", label: "30天" },
            ]}
          />
        </HStack>

        <HStack alignment="bottom" spacing={12} frame={{ maxWidth: "infinity" }}>
          <VStack alignment="leading" spacing={3} layoutPriority={1}>
            <Text
              font={Type.hero}
              fontDesign="rounded"
              fontWeight="bold"
              foregroundStyle={theme.inkPrimary}
              monospacedDigit={true}
              minScaleFactor={0.78}
              allowsTightening={true}
              lineLimit={1}
              contentTransition="numericText"
              animation={
                Motion.metricRoll() ? { animation: Motion.metricRoll()!, value: costUsd } : undefined
              }
            >
              {formatMoney(costUsd, settings.currency, snapshot.fxRate)}
            </Text>
            <Text font={Type.caption} foregroundStyle={theme.inkSecondary} monospacedDigit={true} lineLimit={1}>
              {usage.credits && usage.credits > 0
                ? `另消耗积分 ${usage.credits.toFixed(1)}`
                : `按汇率 1 USD ≈ ¥${snapshot.fxRate.toFixed(2)} 折算`}
            </Text>
          </VStack>

          <Spacer />

          {savedUsd > 0.01 ? (
            <VStack alignment="trailing" spacing={4}>
              <StatusPill
                label={`路由已省 ${formatMoney(savedUsd, settings.currency, snapshot.fxRate)}`}
                color={theme.sage}
                background={theme.sageSoft}
                icon="arrow.down.right"
                fontSize={Type.caption}
              />
              {savedRatio > 0.01 ? (
                <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true} lineLimit={1}>
                  {`较单跑主力省 ${Math.round(savedRatio * 100)}%`}
                </Text>
              ) : null}
            </VStack>
          ) : null}
        </HStack>

        <Hairline paletteId={settings.palette} />

        {/* 三列克制体感读数 */}
        <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
          <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <HStack spacing={5} alignment="center">
              <Circle fill={paceColor} frame={{ width: 6, height: 6 }} />
              <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineLimit={1}>
                响应体感
              </Text>
            </HStack>
            <Text
              font={Type.title}
              fontWeight="semibold"
              foregroundStyle={theme.inkPrimary}
              minScaleFactor={0.85}
              lineLimit={1}
            >
              {pace.label}
            </Text>
            <Text
              font={Type.caption}
              foregroundStyle={theme.inkMuted}
              monospacedDigit={true}
              minScaleFactor={0.85}
              lineLimit={1}
            >
              {`首字 ${formatLatency(avgTtftMs)}`}
            </Text>
          </VStack>

          <Hairline paletteId={settings.palette} vertical={true} height={38} />

          <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <HStack spacing={5} alignment="center">
              <Circle fill={theme.sage} frame={{ width: 6, height: 6 }} />
              <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineLimit={1}>
                缓存省流
              </Text>
            </HStack>
            <Text
              font={Type.title}
              fontWeight="semibold"
              foregroundStyle={theme.inkPrimary}
              monospacedDigit={true}
              minScaleFactor={0.85}
              lineLimit={1}
              contentTransition="numericText"
            >
              {`${Math.round(cacheRatio * 100)}%`}
            </Text>
            <Text
              font={Type.caption}
              foregroundStyle={theme.inkMuted}
              monospacedDigit={true}
              minScaleFactor={0.85}
              lineLimit={1}
            >
              {`命中 ${formatTokensCompact(usage.cache_read || 0)}`}
            </Text>
          </VStack>

          <Hairline paletteId={settings.palette} vertical={true} height={38} />

          <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <HStack spacing={5} alignment="center">
              <Circle fill={theme.accent} frame={{ width: 6, height: 6 }} />
              <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineLimit={1}>
                生成速度
              </Text>
            </HStack>
            <Text
              font={Type.title}
              fontWeight="semibold"
              foregroundStyle={theme.inkPrimary}
              monospacedDigit={true}
              minScaleFactor={0.82}
              allowsTightening={true}
              lineLimit={1}
            >
              {decodeSpeed}
            </Text>
            <Text
              font={Type.caption}
              foregroundStyle={theme.inkMuted}
              monospacedDigit={true}
              minScaleFactor={0.85}
              lineLimit={1}
            >
              {`输出 ${formatTokensCompact(usage.output || 0)}`}
            </Text>
          </VStack>
        </HStack>
      </GlassCard>

      {/* 4. 趋势与省钱对比图表卡 */}
      <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
        <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
          <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary} lineLimit={1}>
              {chartMode === "rhythm" ? "请求节奏" : "路由省钱对比"}
            </Text>
            <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true} lineLimit={1}>
              {chartMode === "rhythm"
                ? selectedRhythmPoint
                  ? `${selectedRhythmPoint.label} · ${formatCount(selectedRhythmPoint.calls)} 次请求`
                  : settings.period === "today"
                  ? "今日逐小时活跃度 · 可滑动查看"
                  : `${friendlyPeriodLabel(settings.period)}每日趋势 · 可滑动查看`
                : "智能路由实花 vs 单跑主力预估"}
            </Text>
          </VStack>
          <SegmentedControl<ChartMode>
            size="compact"
            paletteId={settings.palette}
            value={chartMode}
            onChange={(m) =>
              runWithSpring(() => {
                setSelectedRhythmLabel(null)
                setChartMode(m)
              }, Motion.surfaceSpring())
            }
            options={[
              { value: "rhythm", label: "节奏" },
              { value: "savings", label: "省钱" },
            ]}
          />
        </HStack>

        {chartMode === "rhythm" ? (
          rhythmPoints.length >= 2 ? (
            <Chart
              frame={{ maxWidth: "infinity", height: 156 }}
              chartLegend="hidden"
              chartXSelection={{
                value: selectedRhythmLabel,
                onChanged: (next: string | number | null) =>
                  setSelectedRhythmLabel(next == null ? null : String(next)),
                valueType: "string",
              }}
              chartXAxis={{
                values: { type: "automatic", desiredCount: 4 },
                gridLine: false,
                tick: false,
              }}
              chartYAxis={{
                position: "leading",
                values: { type: "automatic", desiredCount: 3 },
                gridLine: { stroke: { lineWidth: 0.5, dash: [3, 3] } },
                tick: false,
              }}
            >
              <AreaChart
                marks={rhythmPoints.map((p) => ({
                  label: p.label,
                  value: p.calls,
                  interpolationMethod: "catmullRom",
                  foregroundStyle: theme.accentSoft,
                }))}
              />
              <LineChart
                marks={rhythmPoints.map((p) => ({
                  label: p.label,
                  value: p.calls,
                  interpolationMethod: "catmullRom",
                  foregroundStyle: theme.accent,
                  lineStyle: { lineWidth: 2.2, lineCap: "round" },
                }))}
              />
              {selectedRhythmPoint ? (
                <RuleLineForLabelChart
                  marks={[
                    {
                      label: selectedRhythmPoint.label,
                      foregroundStyle: theme.hairline,
                      annotation: {
                        position: "top",
                        overflowResolution: { x: "fit", y: "disabled" },
                        content: (
                          <ZStack
                            padding={{ horizontal: 8, vertical: 4 }}
                            background={
                              <RoundedRectangle
                                cornerRadius={8}
                                style="continuous"
                                fill={theme.surfaceElevated}
                              />
                            }
                          >
                            <Text
                              font={Type.micro}
                              fontWeight="semibold"
                              foregroundStyle={theme.inkPrimary}
                              monospacedDigit={true}
                            >
                              {`${selectedRhythmPoint.label} · ${formatCount(selectedRhythmPoint.calls)} 次`}
                            </Text>
                          </ZStack>
                        ),
                      },
                    },
                  ]}
                />
              ) : null}
            </Chart>
          ) : (
            <QuietEmptyState
              systemImage="chart.xyaxis.line"
              title="暂无趋势点"
              message="该时间段还没有足够的请求样本，发起对话后将自动绘制节奏曲线。"
              paletteId={settings.palette}
            />
          )
        ) : savingsPoints.length >= 2 ? (
          <VStack alignment="leading" spacing={10} frame={{ maxWidth: "infinity" }}>
            <Chart
              frame={{ maxWidth: "infinity", height: 156 }}
              chartLegend="hidden"
              chartXAxis={{
                values: { type: "automatic", desiredCount: 4 },
                gridLine: false,
                tick: false,
              }}
              chartYAxis={{
                position: "leading",
                values: { type: "automatic", desiredCount: 3 },
                gridLine: { stroke: { lineWidth: 0.5, dash: [3, 3] } },
                tick: false,
              }}
            >
              <LineCategoryChart
                marks={savingsPoints.map((m) => ({
                  label: m.label,
                  value: m.value,
                  category: m.category,
                  interpolationMethod: "monotone",
                  foregroundStyle: m.category === "智能路由" ? theme.sage : theme.inkMuted,
                  lineStyle:
                    m.category === "智能路由"
                      ? { lineWidth: 2.4, lineCap: "round" }
                      : { lineWidth: 1.6, lineCap: "round", dash: [4, 3] },
                }))}
              />
            </Chart>
            <HStack spacing={12} alignment="center" frame={{ maxWidth: "infinity", alignment: "leading" }}>
              <HStack spacing={5} alignment="center">
                <RoundedRectangle cornerRadius={2} fill={theme.sage} frame={{ width: 12, height: 3 }} />
                <Text font={Type.caption} foregroundStyle={theme.inkSecondary} monospacedDigit={true} lineLimit={1}>
                  {`路由实花 ${formatMoney(snapshot.saved.cost || 0, settings.currency, snapshot.fxRate)}`}
                </Text>
              </HStack>
              <HStack spacing={5} alignment="center">
                <RoundedRectangle cornerRadius={2} fill={theme.inkMuted} frame={{ width: 12, height: 3 }} />
                <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true} lineLimit={1}>
                  {`单跑主力 ${formatMoney(snapshot.saved.alone || 0, settings.currency, snapshot.fxRate)}`}
                </Text>
              </HStack>
            </HStack>
          </VStack>
        ) : (
          <QuietEmptyState
            systemImage="leaf"
            title="暂无省钱对比数据"
            message="当路由组产生跨模型调度记录后，这里会展示实花与主力单跑的差额曲线。"
            paletteId={settings.palette}
          />
        )}
      </GlassCard>

      {/* 5. 78 天静谧活跃热力图 */}
      <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
            近 78 天活跃印记
          </Text>
          <Spacer />
          <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true}>
            {`累计 ${formatCount(heatmapGrid.totalCalls78)} 次`}
          </Text>
        </HStack>

        <GeometryReader frame={{ maxWidth: "infinity", height: 126 }}>
          {(proxy: { size: { width: number; height: number } }) => {
            const gap = 4
            const cell = Math.max(12, Math.min(18, Math.floor((proxy.size.width - gap * 12) / 13)))
            const r = Math.max(3, Math.round(cell * 0.24))
            return (
              <HStack spacing={gap} frame={{ maxWidth: "infinity", alignment: "center" }}>
                {heatmapGrid.cols.map((col, colIdx) => (
                  <VStack key={`c-${colIdx}`} spacing={gap}>
                    {col.map((tile) => (
                      <RoundedRectangle
                        key={tile.key}
                        cornerRadius={r}
                        style="continuous"
                        fill={theme.heatmapLevels[tile.level]}
                        frame={{ width: cell, height: cell }}
                      />
                    ))}
                  </VStack>
                ))}
              </HStack>
            )
          }}
        </GeometryReader>

        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
            单色阶静谧呈现，越深越活跃
          </Text>
          <Spacer />
          <HStack spacing={4} alignment="center">
            <Text font={Type.micro} foregroundStyle={theme.inkMuted}>
              少
            </Text>
            {[0, 1, 2, 3, 4].map((lv) => (
              <RoundedRectangle
                key={`lv-${lv}`}
                cornerRadius={2.5}
                style="continuous"
                fill={theme.heatmapLevels[lv as 0 | 1 | 2 | 3 | 4]}
                frame={{ width: 10, height: 10 }}
              />
            ))}
            <Text font={Type.micro} foregroundStyle={theme.inkMuted}>
              多
            </Text>
          </HStack>
        </HStack>
      </GlassCard>

      {/* 6. 活跃主力模型一览 */}
      {topModels.length > 0 ? (
        <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
          <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
            <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
              主力模型分布
            </Text>
            <Spacer />
            <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
              {friendlyPeriodLabel(settings.period)}
            </Text>
          </HStack>

          <VStack alignment="leading" spacing={12} frame={{ maxWidth: "infinity" }}>
            {topModels.map((m, idx) => {
              const ratio = Number(m.calls || 0) / topModelMaxCalls
              return (
                <VStack key={`${m.id}-${idx}`} alignment="leading" spacing={6} frame={{ maxWidth: "infinity" }}>
                  <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
                    <Image
                      systemName={providerSymbol(m.provider || m.id)}
                      font={13}
                      foregroundStyle={idx === 0 ? theme.accent : theme.inkSecondary}
                    />
                    <Text
                      font={Type.subhead}
                      fontWeight="semibold"
                      foregroundStyle={theme.inkPrimary}
                      lineLimit={1}
                    >
                      {m.name || shortModelName(m.model || m.id)}
                    </Text>
                    <Spacer />
                    <Text
                      font={Type.caption}
                      fontWeight="medium"
                      foregroundStyle={theme.inkSecondary}
                      monospacedDigit={true}
                      fixedSize={{ horizontal: true, vertical: false }}
                      lineLimit={1}
                    >
                      {`${formatCount(m.calls)} 次`}
                      {m.cost && m.cost > 0
                        ? ` · ${formatMoney(m.cost, settings.currency, snapshot.fxRate)}`
                        : ""}
                    </Text>
                  </HStack>
                  <FluidBar
                    fraction={ratio}
                    color={idx === 0 ? theme.accent : theme.sage}
                    trackColor={theme.track}
                    height={6}
                  />
                </VStack>
              )
            })}
          </VStack>
        </GlassCard>
      ) : null}
    </VStack>
  )
}
