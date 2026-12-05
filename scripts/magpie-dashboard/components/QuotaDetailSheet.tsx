import {
  AreaChart,
  Button,
  Chart,
  HStack,
  Image,
  LineChart,
  NavigationStack,
  RoundedRectangle,
  RuleLineForLabelChart,
  ScrollView,
  Spacer,
  Text,
  useMemo,
  useState,
  VStack,
  ZStack,
} from "scripting"
import type {
  MagpieQuotaHistoryEntry,
  MagpieSettings,
  NormalizedQuotaCard,
} from "../models/types"
import {
  formatCountdown,
  maskIdentity,
  relativeTimeText,
} from "../utils/format"
import { hapticLight } from "../utils/motion"
import {
  adaptiveProminentButtonStyle,
  adaptiveSecondaryButtonStyle,
  getTheme,
  providerSymbol,
  quotaHealthColor,
  Space,
  Type,
} from "../utils/theme"
import { QuotaHealthPill, StatusPill } from "./Badges"
import { FluidBar } from "./FluidBar"
import { GlassCard, Hairline } from "./GlassSurface"
import { ProgressRing } from "./ProgressRing"
import { QuietEmptyState } from "./States"

export function QuotaDetailSheet(props: {
  quota: NormalizedQuotaCard
  history: MagpieQuotaHistoryEntry[]
  settings: MagpieSettings
  refreshing: boolean
  onRefreshSingle: (quota: NormalizedQuotaCard) => void
  onTogglePin: (quotaKey: string) => void
  onDismiss: () => void
}) {
  const { quota, settings } = props
  const theme = getTheme(settings.palette)
  const primary = quota.primaryWindow
  const isBalanceCard = !quota.hasRealWindows && Boolean(quota.balanceText)
  const isSubscriptionOnly = !quota.hasRealWindows && !quota.balanceText
  const ringColor = quota.hasRealWindows
    ? quotaHealthColor(primary.remainingPercent, quota.isExhausted, theme)
    : isBalanceCard
    ? theme.accent
    : theme.sage
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const matchedHistory = useMemo(() => {
    const match = props.history.find(
      (h) =>
        h.provider === quota.provider &&
        (!quota.user || !h.user || h.user.toLowerCase() === quota.user.toLowerCase())
    )
    if (!match || !Array.isArray(match.lines)) return null
    const bestLine = [...match.lines].sort(
      (a, b) => (b.points?.length || 0) - (a.points?.length || 0)
    )[0]
    if (!bestLine || !Array.isArray(bestLine.points) || bestLine.points.length < 2) return null
    return {
      name: bestLine.name,
      points: bestLine.points.slice(-30).map((pt) => {
        const d = new Date(pt.at)
        const lbl = Number.isNaN(d.getTime())
          ? pt.at.slice(5, 10)
          : `${d.getMonth() + 1}/${d.getDate()}`
        return {
          label: lbl,
          left: Math.min(100, Math.max(0, Number(pt.left ?? 0))),
        }
      }),
    }
  }, [props.history, quota.provider, quota.user])

  const selectedPoint = useMemo(() => {
    if (!matchedHistory || !selectedDate) return null
    return matchedHistory.points.find((p) => p.label === selectedDate) || null
  }, [matchedHistory, selectedDate])

  return (
    <NavigationStack>
      <ScrollView
        navigationTitle={quota.name}
        navigationBarTitleDisplayMode="inline"
        background={theme.canvas}
        toolbar={{
          topBarTrailing: (
            <Button title="完成" action={props.onDismiss} />
          ),
        }}
      >
        <VStack
          alignment="leading"
          spacing={Space.sectionGap}
          padding={{ horizontal: Space.pageX, vertical: 16 }}
          frame={{ maxWidth: "infinity" }}
        >
          {/* 主液位仪表卡 */}
          <GlassCard paletteId={settings.palette} padding={Space.heroPad} alignment="center" spacing={14}>
            <HStack spacing={8} alignment="center">
              <Image
                systemName={providerSymbol(quota.provider)}
                font={16}
                foregroundStyle={ringColor}
              />
              <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                {quota.name}
              </Text>
              {quota.plan ? (
                <Text
                  font={Type.micro}
                  fontWeight="semibold"
                  foregroundStyle={theme.inkSecondary}
                  padding={{ horizontal: 8, vertical: 3 }}
                  background={<RoundedRectangle cornerRadius={7} style="continuous" fill={theme.track} />}
                >
                  {quota.plan}
                </Text>
              ) : null}
            </HStack>

            <ProgressRing
              fraction={primary.remainingPercent / 100}
              size={124}
              lineWidth={10}
              color={ringColor}
              trackColor={theme.track}
            >
              <VStack alignment="center" spacing={2}>
                <Text
                  font={isBalanceCard ? 22 : 26}
                  fontDesign="rounded"
                  fontWeight="bold"
                  foregroundStyle={theme.inkPrimary}
                  monospacedDigit={true}
                  minScaleFactor={0.75}
                  allowsTightening={true}
                  lineLimit={1}
                  contentTransition="numericText"
                >
                  {isBalanceCard
                    ? quota.balanceText
                    : isSubscriptionOnly
                    ? "有效"
                    : `${Math.round(primary.remainingPercent)}%`}
                </Text>
                <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
                  {primary.displayName}
                </Text>
              </VStack>
            </ProgressRing>

            <HStack spacing={8} alignment="center">
              <QuotaHealthPill
                remainingPercent={primary.remainingPercent}
                isExhausted={quota.isExhausted}
                paletteId={settings.palette}
              />
              {quota.resetCardsCount > 0 ? (
                <StatusPill
                  label={`重置卡 ×${quota.resetCardsCount}`}
                  color={theme.accent}
                  background={theme.accentSoft}
                  icon="arrow.counterclockwise"
                />
              ) : null}
            </HStack>

            <Text font={Type.caption} foregroundStyle={theme.inkMuted} multilineTextAlignment="center">
              {[
                quota.user ? maskIdentity(quota.user, settings.privacyMask) : "",
                formatCountdown(primary.resetSecs, primary.resetsAt),
                quota.readAt ? `同步于 ${relativeTimeText(quota.readAt)}` : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </GlassCard>

          {/* 全窗口明细 */}
          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
            <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
              配额窗口明细
            </Text>
            <VStack alignment="leading" spacing={13} frame={{ maxWidth: "infinity" }}>
              {quota.windows.map((win, idx) => {
                const barColor = quotaHealthColor(win.remainingPercent, win.remainingPercent <= 0, theme)
                return (
                  <VStack key={`${win.name}-${idx}`} alignment="leading" spacing={6} frame={{ maxWidth: "infinity" }}>
                    <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                      <Text font={Type.title} fontWeight="medium" foregroundStyle={theme.inkPrimary}>
                        {win.displayName}
                      </Text>
                      <Spacer />
                      <Text
                        font={Type.subhead}
                        fontWeight="semibold"
                        foregroundStyle={barColor}
                        monospacedDigit={true}
                      >
                        {win.displayValue || `剩余 ${Math.round(win.remainingPercent)}%`}
                      </Text>
                    </HStack>
                    <FluidBar
                      fraction={win.remainingPercent / 100}
                      color={barColor}
                      trackColor={theme.track}
                      height={7}
                    />
                    <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                      <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true}>
                        {isBalanceCard
                          ? "按量扣减"
                          : isSubscriptionOnly && quota.until
                          ? `有效期至 ${quota.until.slice(0, 10)}`
                          : formatCountdown(win.resetSecs, win.resetsAt)}
                      </Text>
                      <Spacer />
                      <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true}>
                        {quota.hasRealWindows ? `已用 ${Math.round(win.usedPercent)}%` : "非限流窗口"}
                      </Text>
                    </HStack>
                    {idx < quota.windows.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                  </VStack>
                )
              })}
            </VStack>
          </GlassCard>

          {/* 45 天余量走势 */}
          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
            <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
              <VStack alignment="leading" spacing={2}>
                <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                  近期余量轨迹
                </Text>
                <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true}>
                  {selectedPoint
                    ? `${selectedPoint.label} · 剩余 ${Math.round(selectedPoint.left)}%`
                    : matchedHistory
                    ? `${matchedHistory.name} · 滑动查看每日余量`
                    : "最长 45 天窗口余量记录"}
                </Text>
              </VStack>
              <Spacer />
            </HStack>

            {matchedHistory ? (
              <Chart
                frame={{ maxWidth: "infinity", height: 150 }}
                chartLegend="hidden"
                chartYScale={{ domain: { from: 0, to: 100 }, type: "linear" }}
                chartXSelection={{
                  value: selectedDate,
                  onChanged: (next: string | number | null) =>
                    setSelectedDate(next == null ? null : String(next)),
                  valueType: "string",
                }}
                chartXAxis={{
                  values: { type: "automatic", desiredCount: 4 },
                  gridLine: false,
                  tick: false,
                }}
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
                    interpolationMethod: "catmullRom",
                    foregroundStyle: theme.accentSoft,
                  }))}
                />
                <LineChart
                  marks={matchedHistory.points.map((pt) => ({
                    label: pt.label,
                    value: pt.left,
                    interpolationMethod: "catmullRom",
                    foregroundStyle: ringColor,
                    lineStyle: { lineWidth: 2.2, lineCap: "round" },
                  }))}
                />
                {selectedPoint ? (
                  <RuleLineForLabelChart
                    marks={[
                      {
                        label: selectedPoint.label,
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
                message="Magpie 收集到至少两次该账号的配额采样后，这里会自动绘出消耗曲线。"
                paletteId={settings.palette}
              />
            )}
          </GlassCard>

          {/* 底部操作 */}
          <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
            <Button
              buttonStyle={adaptiveProminentButtonStyle()}
              disabled={props.refreshing}
              frame={{ maxWidth: "infinity" }}
              action={() => {
                hapticLight()
                props.onRefreshSingle(quota)
              }}
            >
              <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
                <Image systemName="arrow.clockwise" font={14} />
                <Text font={Type.body} fontWeight="semibold">
                  {props.refreshing ? "正在向远程刷新..." : "立即刷新此账号"}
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
                <Image
                  systemName={quota.pinned ? "pin.slash.fill" : "pin.fill"}
                  font={13}
                />
                <Text font={Type.body} fontWeight="medium">
                  {quota.pinned ? "取消置顶" : "置顶"}
                </Text>
              </HStack>
            </Button>
          </HStack>
        </VStack>
      </ScrollView>
    </NavigationStack>
  )
}
