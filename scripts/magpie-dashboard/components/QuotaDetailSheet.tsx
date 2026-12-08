import {
  AreaChart,
  Button,
  Chart,
  HStack,
  Image,
  LineChart,
  List,
  NavigationStack,
  RoundedRectangle,
  RuleLineForLabelChart,
  Section,
  Spacer,
  Text,
  VStack,
  ZStack,
  useMemo,
  useState,
  type CommonViewProps,
} from "scripting"
import type { MagpieQuotaHistoryEntry, MagpieSettings, NormalizedQuotaCard } from "../models/types"
import {
  formatCountdown,
  friendlyWindowName,
  maskIdentity,
  relativeTimeText,
  subscriptionStatus,
} from "../utils/format"
import { hapticLight, Motion } from "../utils/motion"
import {
  adaptiveProminentButtonStyle,
  adaptiveSecondaryButtonStyle,
  quotaHealthColor,
  SystemTint,
  Type,
} from "../utils/theme"
import { ChartDates, ProgressRing, QuietEmptyState, QuotaHealthPill, QuotaProgressBar, StatusPill } from "./Primitives"
import { ProviderIcon, providerCardFill } from "./ProviderIcon"
import { HeroGlassCard, insetListRowProps, SurfaceCard } from "./Surface"

export function QuotaDetailSheet(props: {
  quota: NormalizedQuotaCard
  history: MagpieQuotaHistoryEntry[]
  settings: MagpieSettings
  refreshing: boolean
  onRefreshSingle: (quota: NormalizedQuotaCard) => void
  onTogglePin: (quotaKey: string) => void
  onDismiss?: () => void
  navigationTransition?: CommonViewProps["navigationTransition"]
  embedded?: boolean
  readOnly?: boolean
}) {
  const { quota, settings } = props
  const primary = quota.primaryWindow
  const roll = Motion.metricRoll()
  const isBalanceCard = !quota.hasRealWindows && Boolean(quota.balanceText)
  const isSubscriptionOnly = !quota.hasRealWindows && !quota.balanceText
  const ringColor = quota.hasRealWindows
    ? quotaHealthColor(primary.remainingPercent, quota.isExhausted)
    : isBalanceCard
      ? SystemTint.accent
      : SystemTint.good
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const matchedHistory = useMemo(() => {
    const match = props.history.find(
      (h) => h.provider === quota.provider && (h.user || "").toLowerCase() === quota.user.toLowerCase()
    )
    if (!match || !Array.isArray(match.lines)) return null
    const bestLine =
      match.lines.find((line) => line?.name === primary.name && Array.isArray(line.points)) ||
      match.lines
        .filter((line) => Array.isArray(line?.points))
        .sort((a, b) => (b.points?.length ?? 0) - (a.points?.length ?? 0))[0]
    if (!bestLine || !Array.isArray(bestLine.points) || bestLine.points.length < 2) return null
    const byDay = new Map<string, { timestamp: number; left: number }>()
    for (const point of bestLine.points) {
      const timestamp = Date.parse(point?.at)
      if (!Number.isFinite(timestamp) || !Number.isFinite(point?.left)) continue
      const label = new Date(timestamp).toISOString().slice(0, 10)
      const previous = byDay.get(label)
      if (!previous || timestamp >= previous.timestamp) {
        byDay.set(label, { timestamp, left: Math.min(100, Math.max(0, point.left)) })
      }
    }
    const points = [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-45)
      .map(([day, point]) => ({ label: day.slice(5).replace("-", "/"), left: point.left }))
    return points.length > 1
      ? { name: friendlyWindowName(bestLine.name), points, labels: points.map((p) => p.label) }
      : null
  }, [props.history, quota.provider, quota.user, primary.name])

  const selectedPoint = useMemo(() => {
    if (!matchedHistory || !selectedDate) return null
    return matchedHistory.points.find((p) => p.label === selectedDate) || null
  }, [matchedHistory, selectedDate])

  const pctText = `${Math.round(primary.remainingPercent)}%`

  const page = (
    <List
      listStyle="insetGroup"
      navigationTitle={quota.name}
      navigationTransition={props.navigationTransition}
      navigationBarTitleDisplayMode="inline"
      toolbar={
        props.embedded
          ? undefined
          : {
              topBarTrailing: <Button title="完成" action={props.onDismiss} />,
            }
      }
    >
      {/* 主液态玻璃仪表卡 */}
      <Section>
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={providerCardFill(quota.provider, quota.icon)} alignment="center" spacing={14}>
            <HStack spacing={8} alignment="center">
              <ProviderIcon id={quota.provider} icon={quota.icon} name={quota.name} size={34} />
              <Text font={Type.section} fontWeight="semibold">
                {quota.name}
              </Text>
              {quota.plan ? (
                <Text
                  font={Type.micro}
                  fontWeight="semibold"
                  foregroundStyle="secondaryLabel"
                  padding={{ horizontal: 8, vertical: 3 }}
                  background={<RoundedRectangle cornerRadius={7} style="continuous" fill={SystemTint.track} />}
                >
                  {quota.plan}
                </Text>
              ) : null}
            </HStack>

            {quota.hasRealWindows ? (
              <ProgressRing fraction={primary.remainingPercent / 100} size={126} lineWidth={10} color={ringColor}>
                <VStack alignment="center" spacing={2}>
                  <Text
                    font={28}
                    fontDesign="rounded"
                    fontWeight="bold"
                    monospacedDigit={true}
                    lineLimit={1}
                    contentTransition={roll ? "numericText" : undefined}
                    animation={roll ? { animation: roll, value: pctText } : undefined}
                  >
                    {pctText}
                  </Text>
                  <Text font={Type.caption} foregroundStyle="secondaryLabel">
                    {primary.displayName}
                  </Text>
                </VStack>
              </ProgressRing>
            ) : (
              <VStack spacing={5} alignment="center" padding={{ vertical: 14 }}>
                <Text font="title2" fontWeight="bold" fontDesign="rounded" monospacedDigit={true}>
                  {isBalanceCard ? quota.balanceText : quota.plan || "暂无额度数据"}
                </Text>
                <Text font="footnote" foregroundStyle="secondaryLabel">
                  {isBalanceCard ? "可用余额" : subscriptionStatus(quota.until)}
                </Text>
              </VStack>
            )}

            <HStack spacing={8} alignment="center">
              {quota.hasRealWindows ? (
                <QuotaHealthPill remainingPercent={primary.remainingPercent} isExhausted={quota.isExhausted} />
              ) : null}
              {quota.resetCardsCount > 0 ? (
                <StatusPill
                  label={`重置卡 ×${quota.resetCardsCount}`}
                  color={SystemTint.accent}
                  icon="arrow.counterclockwise"
                />
              ) : null}
            </HStack>

            <Text font={Type.caption} foregroundStyle="secondaryLabel" multilineTextAlignment="center">
              {[
                quota.user ? maskIdentity(quota.user, settings.privacyMask) : "",
                quota.hasRealWindows ? formatCountdown(primary.resetSecs, primary.resetsAt) : "",
                quota.readAt ? `同步于 ${relativeTimeText(quota.readAt)}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </HeroGlassCard>
        </VStack>
      </Section>

      {/* 全窗口明细 */}
      {quota.hasRealWindows ? (
        <Section header={<Text>配额窗口明细</Text>}>
          {quota.windows.map((win, idx) => {
            const barColor = quotaHealthColor(win.remainingPercent, win.remainingPercent <= 0)
            return (
              <VStack key={`${win.name}-${idx}`} alignment="leading" spacing={6} padding={{ vertical: 3 }}>
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <Text font={Type.subhead} fontWeight="semibold">
                    {win.displayName}
                  </Text>
                  <Spacer />
                  <Text font={Type.subhead} fontWeight="semibold" fontDesign="rounded" foregroundStyle={barColor} monospacedDigit={true}>
                    {win.displayValue || `剩余 ${Math.round(win.remainingPercent)}%`}
                  </Text>
                </HStack>
                <QuotaProgressBar
                  fraction={win.remainingPercent / 100}
                  remainingPercent={win.remainingPercent}
                  isExhausted={win.remainingPercent <= 0}
                />
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                    {isBalanceCard
                      ? "按量扣减"
                      : isSubscriptionOnly
                        ? subscriptionStatus(quota.until)
                        : formatCountdown(win.resetSecs, win.resetsAt)}
                  </Text>
                  <Spacer />
                  <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                    {`已用 ${Math.round(win.usedPercent)}%`}
                  </Text>
                </HStack>
              </VStack>
            )
          })}
        </Section>
      ) : null}

      {/* 45 天余量走势图 */}
      {quota.hasRealWindows ? (
        <Section header={<Text>近期余量走势</Text>}>
          <VStack {...insetListRowProps()}>
            <SurfaceCard spacing={10}>
              <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                {selectedPoint
                  ? `${selectedPoint.label} · 剩余 ${Math.round(selectedPoint.left)}%`
                  : matchedHistory
                    ? `${matchedHistory.name} · 横向拖动查看每日余量`
                    : "最长 45 天窗口余量记录"}
              </Text>

              {matchedHistory ? (
                <Chart
                  frame={{ maxWidth: "infinity", height: 155 }}
                  chartLegend="hidden"
                  chartYScale={{ domain: { from: 0, to: 100 }, type: "linear" }}
                  chartXSelection={{
                    value: selectedDate,
                    onChanged: (next: string | number | null) => setSelectedDate(next == null ? null : String(next)),
                    valueType: "string",
                  }}
                  chartXAxis="hidden"
                  chartYAxis={{
                    position: "leading",
                    values: { type: "values", values: [0, 50, 100] },
                    gridLine: { stroke: { lineWidth: 0.5, dash: [3, 3] } },
                    tick: false,
                  }}
                >
                  <AreaChart
                    marks={matchedHistory.points.map((pt) => ({
                      label: pt.label,
                      value: pt.left,
                      interpolationMethod: "monotone",
                      foregroundStyle: SystemTint.badgeBg,
                    }))}
                  />
                  <LineChart
                    marks={matchedHistory.points.map((pt) => ({
                      label: pt.label,
                      value: pt.left,
                      interpolationMethod: "monotone",
                      foregroundStyle: ringColor,
                      lineStyle: { lineWidth: 2.2, lineCap: "round" },
                    }))}
                  />
                  {selectedPoint ? (
                    <RuleLineForLabelChart
                      marks={[
                        {
                          label: selectedPoint.label,
                          foregroundStyle: SystemTint.hairline,
                          annotation: {
                            position: "top",
                            overflowResolution: { x: "fit", y: "disabled" },
                            content: (
                              <ZStack
                                padding={{ horizontal: 8, vertical: 4 }}
                                background={<RoundedRectangle cornerRadius={8} style="continuous" fill={SystemTint.surface} />}
                              >
                                <Text font={Type.micro} fontWeight="semibold" monospacedDigit={true}>
                                  {`${selectedPoint.label} · ${Math.round(selectedPoint.left)}%`}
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
                  systemImage="chart.line.uptrend.xyaxis"
                  title="历史轨迹积累中"
                  message="Magpie 收集到至少两次该账号配额采样后会自动绘出曲线。"
                />
              )}
              {matchedHistory ? <ChartDates labels={matchedHistory.labels} /> : null}
            </SurfaceCard>
          </VStack>
        </Section>
      ) : null}

      {/* 底部操作 */}
      <Section>
        <HStack spacing={10} {...insetListRowProps()}>
          <Button
            buttonStyle={adaptiveProminentButtonStyle()}
            disabled={props.refreshing || props.readOnly}
            frame={{ maxWidth: "infinity" }}
            action={() => {
              hapticLight()
              props.onRefreshSingle(quota)
            }}
          >
            <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
              <Image systemName="arrow.clockwise" font={14} />
              <Text font={Type.body} fontWeight="semibold">
                {props.refreshing ? "正在刷新..." : "立即刷新此账号"}
              </Text>
            </HStack>
          </Button>

          <Button
            buttonStyle={adaptiveSecondaryButtonStyle()}
            action={() => {
              hapticLight()
              props.onTogglePin(quota.key)
            }}
          >
            <HStack spacing={5} alignment="center">
              <Image systemName={quota.pinned ? "pin.slash.fill" : "pin.fill"} font={13} />
              <Text font={Type.body} fontWeight="medium">
                {quota.pinned ? "取消置顶" : "置顶"}
              </Text>
            </HStack>
          </Button>
        </HStack>
      </Section>
    </List>
  )

  return props.embedded ? page : <NavigationStack>{page}</NavigationStack>
}
