import {
  Button,
  HStack,
  Image,
  List,
  NavigationStack,
  RoundedRectangle,
  Section,
  Spacer,
  Text,
  VStack,
  useMemo,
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
import { hapticLight } from "../utils/motion"
import {
  adaptiveProminentButtonStyle,
  adaptiveSecondaryButtonStyle,
  heroAccentGradient,
  quotaHealthColor,
  remainingQuotaColor,
  SystemTint,
  Type,
} from "../utils/theme"
import { ChartDates, ProgressRing, QuietEmptyState, QuotaHealthPill, QuotaProgressBar, StatusPill } from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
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
  const primary = quota.primaryWindow ?? {
    name: "primary",
    displayName: "主配额",
    remainingPercent: 0,
    usedPercent: 0,
  }
  const primaryPct = Number.isFinite(primary.remainingPercent) ? Math.min(100, Math.max(0, primary.remainingPercent)) : 0
  const isBalanceCard = !quota.hasRealWindows && Boolean(quota.balanceText)
  const isSubscriptionOnly = !quota.hasRealWindows && !quota.balanceText
  const ringColor = quota.hasRealWindows
    ? quotaHealthColor(primaryPct, quota.isExhausted)
    : isBalanceCard
      ? SystemTint.accent
      : SystemTint.good
  const heroHex = !quota.hasRealWindows
    ? isBalanceCard
      ? "#5856D6"
      : "#34C759"
    : quota.isExhausted || primaryPct <= 0
      ? "#8E8E93"
      : primaryPct <= 15
        ? "#FF3B30"
        : primaryPct <= 40
          ? "#FF9500"
          : "#34C759"

  const matchedHistory = useMemo(() => {
    try {
      const historyList = Array.isArray(props.history) ? props.history : []
      const targetUser = (quota.user || "").toLowerCase()
      const match = historyList.find(
        (h) => h && h.provider === quota.provider && (h.user || "").toLowerCase() === targetUser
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
        .slice(-20)
        .map(([day, point]) => ({ label: day.slice(5).replace("-", "/"), left: point.left }))
      return points.length > 1
        ? { name: friendlyWindowName(bestLine.name), points, labels: points.map((p) => p.label) }
        : null
    } catch {
      return null
    }
  }, [props.history, quota.provider, quota.user, primary.name])

  const pctText = `${Math.round(primaryPct)}%`
  const windows = Array.isArray(quota.windows) ? quota.windows : []
  const metaLine = [
    quota.user ? maskIdentity(quota.user, settings.privacyMask) : "",
    quota.hasRealWindows ? formatCountdown(primary.resetSecs, primary.resetsAt) : "",
    quota.readAt ? `同步于 ${relativeTimeText(quota.readAt)}` : "",
  ]
    .filter(Boolean)
    .join(" · ")

  const page = (
    <List
      listStyle="insetGroup"
      navigationTitle={quota.name || "额度详情"}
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
      {/* 主仪表卡 */}
      <Section>
        <VStack {...insetListRowProps()}>
          <HeroGlassCard fill={heroAccentGradient(heroHex)} alignment="center" spacing={14}>
            <HStack spacing={8} alignment="center">
              <ProviderIcon id={quota.provider} icon={quota.icon} name={quota.name} size={34} />
              <Text font={Type.section} fontWeight="semibold" lineLimit={1}>
                {quota.name}
              </Text>
              {quota.plan ? (
                <Text
                  font={Type.micro}
                  fontWeight="semibold"
                  foregroundStyle="secondaryLabel"
                  padding={{ horizontal: 8, vertical: 3 }}
                  background={<RoundedRectangle cornerRadius={7} style="continuous" fill={SystemTint.track} />}
                  lineLimit={1}
                >
                  {quota.plan}
                </Text>
              ) : null}
            </HStack>

            {quota.hasRealWindows ? (
              <ProgressRing fraction={primaryPct / 100} size={116} lineWidth={9} color={ringColor} delayMs={40}>
                <VStack alignment="center" spacing={2}>
                  <Text
                    font={26}
                    fontDesign="rounded"
                    fontWeight="bold"
                    monospacedDigit={true}
                    lineLimit={1}
                  >
                    {pctText}
                  </Text>
                  <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>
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
                <QuotaHealthPill remainingPercent={primaryPct} isExhausted={quota.isExhausted} />
              ) : null}
              {quota.resetCardsCount > 0 ? (
                <StatusPill
                  label={`重置卡 ×${quota.resetCardsCount}`}
                  color={SystemTint.accent}
                  icon="arrow.counterclockwise"
                />
              ) : null}
            </HStack>

            {metaLine ? (
              <Text font={Type.caption} foregroundStyle="secondaryLabel" multilineTextAlignment="center">
                {metaLine}
              </Text>
            ) : null}
          </HeroGlassCard>
        </VStack>
      </Section>

      {/* 全窗口明细 */}
      {quota.hasRealWindows && windows.length > 0 ? (
        <Section header={<Text>配额窗口明细</Text>}>
          {windows.map((win, idx) => {
            const rem = Number.isFinite(win.remainingPercent) ? Math.min(100, Math.max(0, win.remainingPercent)) : 0
            const used = Number.isFinite(win.usedPercent) ? Math.min(100, Math.max(0, win.usedPercent)) : Math.max(0, 100 - rem)
            const barColor = quotaHealthColor(rem, rem <= 0)
            return (
              <VStack key={`${win.name}-${idx}`} alignment="leading" spacing={6} padding={{ vertical: 3 }}>
                <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                  <Text font={Type.subhead} fontWeight="semibold">
                    {win.displayName}
                  </Text>
                  <Spacer />
                  <Text font={Type.subhead} fontWeight="semibold" fontDesign="rounded" foregroundStyle={barColor} monospacedDigit={true}>
                    {win.displayValue || `剩余 ${Math.round(rem)}%`}
                  </Text>
                </HStack>
                <QuotaProgressBar
                  fraction={rem / 100}
                  remainingPercent={rem}
                  isExhausted={rem <= 0}
                  delayMs={Math.min(160, idx * 40)}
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
                    {`已用 ${Math.round(used)}%`}
                  </Text>
                </HStack>
              </VStack>
            )
          })}
        </Section>
      ) : null}

      {/* 近期余量走势（纯 SwiftUI 轻量柱阵，零 Charts 桥接崩溃风险） */}
      {quota.hasRealWindows ? (
        <Section header={<Text>近期余量走势</Text>}>
          <VStack {...insetListRowProps()}>
            <SurfaceCard spacing={10}>
              <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                  {matchedHistory
                    ? `${matchedHistory.name} · 近 ${matchedHistory.points.length} 次采样`
                    : "最长 45 天窗口余量记录"}
                </Text>
                <Spacer />
                {matchedHistory ? (
                  <Text font={Type.micro} fontWeight="semibold" foregroundStyle={ringColor} monospacedDigit={true}>
                    {`最新 ${Math.round(matchedHistory.points[matchedHistory.points.length - 1]?.left ?? 0)}%`}
                  </Text>
                ) : null}
              </HStack>

              {matchedHistory ? (
                <VStack spacing={6} frame={{ maxWidth: "infinity" }}>
                  <HStack alignment="bottom" spacing={4} frame={{ maxWidth: "infinity", height: 96 }}>
                    {matchedHistory.points.map((pt, idx) => {
                      const barH = Math.max(6, Math.round((pt.left / 100) * 90))
                      const barTone = remainingQuotaColor(pt.left, pt.left <= 0)
                      return (
                        <VStack key={`${pt.label}-${idx}`} alignment="center" frame={{ maxWidth: "infinity", height: 96, alignment: "bottom" }}>
                          <RoundedRectangle
                            cornerRadius={3}
                            style="continuous"
                            fill={barTone}
                            frame={{ maxWidth: "infinity", height: barH }}
                            opacity={idx === matchedHistory.points.length - 1 ? 1 : 0.78}
                          />
                        </VStack>
                      )
                    })}
                  </HStack>
                  <ChartDates labels={matchedHistory.labels} />
                </VStack>
              ) : (
                <QuietEmptyState
                  systemImage="chart.line.uptrend.xyaxis"
                  title="历史轨迹积累中"
                  message="Magpie 收集到至少两次该账号配额采样后会自动绘出曲线。"
                />
              )}
            </SurfaceCard>
          </VStack>
        </Section>
      ) : null}

      {/* 底部操作 */}
      <Section>
        <HStack spacing={10} padding={{ vertical: 4 }}>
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
            frame={{ maxWidth: "infinity" }}
            action={() => {
              hapticLight()
              props.onTogglePin(quota.key)
            }}
          >
            <HStack spacing={5} alignment="center" frame={{ maxWidth: "infinity" }}>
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
