import {
  Button,
  Capsule,
  HStack,
  Image,
  RoundedRectangle,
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
  NormalizedQuotaCard,
} from "../models/types"
import {
  formatCountdown,
  maskIdentity,
} from "../utils/format"
import { hapticLight, Motion, runWithSpring } from "../utils/motion"
import {
  getTheme,
  providerSymbol,
  quotaHealthColor,
  Radius,
  Space,
  Type,
} from "../utils/theme"
import { QuotaHealthPill, StatusPill } from "./Badges"
import { FluidBar } from "./FluidBar"
import { GlassCard } from "./GlassSurface"
import { ProgressRing } from "./ProgressRing"
import { QuotaDetailSheet } from "./QuotaDetailSheet"
import { SegmentedControl, SignalChip } from "./SegmentedControl"
import { QuietEmptyState } from "./States"

type QuotaFilter = "all" | "attention" | "pinned"

export function QuotasTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  busyAction: string | null
  onTogglePin: (quotaKey: string) => void
  onRefreshSingleQuota: (quota: NormalizedQuotaCard) => void
  onRefreshAllQuotas: () => void
}) {
  const { snapshot, settings } = props
  const theme = getTheme(settings.palette)
  const [filter, setFilter] = useState<QuotaFilter>("all")
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const attentionCount = useMemo(
    () =>
      snapshot.quotas.filter(
        (q) => q.hasRealWindows && (q.isExhausted || q.worstRemainingPercent <= 38)
      ).length,
    [snapshot.quotas]
  )
  const totalResetCards = useMemo(
    () => snapshot.quotas.reduce((acc, q) => acc + (q.resetCardsCount || 0), 0),
    [snapshot.quotas]
  )

  const filtered = useMemo(() => {
    if (filter === "attention") {
      return snapshot.quotas.filter(
        (q) => q.hasRealWindows && (q.isExhausted || q.worstRemainingPercent <= 38)
      )
    }
    if (filter === "pinned") {
      return snapshot.quotas.filter((q) => q.pinned)
    }
    return snapshot.quotas
  }, [snapshot.quotas, filter])

  const selectedQuota = useMemo(
    () => snapshot.quotas.find((q) => q.key === selectedKey) || null,
    [snapshot.quotas, selectedKey]
  )

  return (
    <VStack
      alignment="leading"
      spacing={Space.sectionGap}
      frame={{ maxWidth: "infinity" }}
      sheet={{
        isPresented: Boolean(selectedQuota),
        onChanged: (presented: boolean) => {
          if (!presented) setSelectedKey(null)
        },
        content: selectedQuota ? (
          <QuotaDetailSheet
            quota={selectedQuota}
            history={snapshot.quotaHistory}
            settings={settings}
            refreshing={props.busyAction === `quota:${selectedQuota.key}`}
            onRefreshSingle={props.onRefreshSingleQuota}
            onTogglePin={props.onTogglePin}
            onDismiss={() => setSelectedKey(null)}
          />
        ) : (
          <VStack />
        ),
      }}
    >
      {/* 顶部三格安静概览 */}
      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        <SignalChip
          label="监控账号"
          value={`${snapshot.quotas.length}`}
          detail="已聚合订阅"
          color={theme.accent}
          paletteId={settings.palette}
        />
        <SignalChip
          label="需关注"
          value={`${attentionCount}`}
          detail={attentionCount > 0 ? "余量 ≤ 38%" : "全部充裕"}
          color={attentionCount > 0 ? theme.amber : theme.sage}
          paletteId={settings.palette}
        />
        <SignalChip
          label="重置卡"
          value={`${totalResetCards}`}
          detail="可用余量"
          color={theme.iris}
          paletteId={settings.palette}
        />
      </HStack>

      {/* 筛选与全量拉取条 */}
      <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
        <SegmentedControl<QuotaFilter>
          size="compact"
          paletteId={settings.palette}
          value={filter}
          onChange={(next) => runWithSpring(() => setFilter(next), Motion.surfaceSpring())}
          options={[
            { value: "all", label: "全部" },
            { value: "attention", label: attentionCount > 0 ? `紧张 (${attentionCount})` : "紧张" },
            { value: "pinned", label: "已置顶" },
          ]}
        />
        <Spacer />
        <Button
          buttonStyle="plain"
          disabled={props.busyAction === "refresh-all-quotas"}
          fixedSize={{ horizontal: true, vertical: false }}
          action={() => {
            hapticLight()
            props.onRefreshAllQuotas()
          }}
        >
          <HStack
            spacing={5}
            alignment="center"
            padding={{ horizontal: 11, vertical: 7 }}
            background={<Capsule fill={theme.accentSoft} />}
          >
            <Image systemName="arrow.clockwise" font={11} foregroundStyle={theme.accent} />
            <Text font={Type.caption} fontWeight="semibold" foregroundStyle={theme.accent} lineLimit={1}>
              {props.busyAction === "refresh-all-quotas" ? "刷新中" : "同步额度"}
            </Text>
          </HStack>
        </Button>
      </HStack>

      {/* 额度卡片列表 */}
      {filtered.length === 0 ? (
        <GlassCard paletteId={settings.palette}>
          <QuietEmptyState
            systemImage={filter === "pinned" ? "pin" : "checkmark.seal"}
            title={
              filter === "attention"
                ? "当前所有额度都很充裕"
                : filter === "pinned"
                ? "还没有置顶的账号"
                : "暂无订阅额度记录"
            }
            message={
              filter === "attention"
                ? "没有余量低于 38% 的订阅窗口，继续保持轻松节奏。"
                : filter === "pinned"
                ? "轻点卡片右上角的图钉图标，即可将主力账号固定在首位及小组件优先位。"
                : "确认 Magpie 侧已登录订阅账号后，下拉即可同步最新水位。"
            }
            paletteId={settings.palette}
          />
        </GlassCard>
      ) : (
        <VStack alignment="leading" spacing={12} frame={{ maxWidth: "infinity" }}>
          {filtered.map((q) => {
            const primary = q.primaryWindow
            const isBalanceCard = !q.hasRealWindows && Boolean(q.balanceText)
            const isSubscriptionOnly = !q.hasRealWindows && !q.balanceText
            const ringColor = q.hasRealWindows
              ? quotaHealthColor(primary.remainingPercent, q.isExhausted, theme)
              : isBalanceCard
              ? theme.accent
              : theme.sage
            const secondaryWindows = q.windows.slice(0, 2)

            return (
              <Button
                key={q.key}
                buttonStyle="plain"
                action={() => {
                  hapticLight()
                  setSelectedKey(q.key)
                }}
              >
                <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
                  {/* 卡片头部 */}
                  <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
                    <ZStack
                      alignment="center"
                      frame={{ width: 34, height: 34 }}
                      background={
                        <RoundedRectangle
                          cornerRadius={10}
                          style="continuous"
                          fill={theme.surfaceElevated}
                        />
                      }
                    >
                      <Image
                        systemName={providerSymbol(q.provider)}
                        font={15}
                        foregroundStyle={ringColor}
                      />
                    </ZStack>

                    <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                      <HStack spacing={6} alignment="center">
                        <Text
                          font={Type.title}
                          fontWeight="semibold"
                          foregroundStyle={theme.inkPrimary}
                          lineLimit={1}
                        >
                          {q.name}
                        </Text>
                        {q.plan ? (
                          <Text
                            font={Type.micro}
                            fontWeight="medium"
                            foregroundStyle={theme.inkSecondary}
                            padding={{ horizontal: 6, vertical: 2 }}
                            background={
                              <RoundedRectangle cornerRadius={5} style="continuous" fill={theme.track} />
                            }
                            fixedSize={{ horizontal: true, vertical: false }}
                            lineLimit={1}
                          >
                            {q.plan}
                          </Text>
                        ) : null}
                      </HStack>
                      {q.user ? (
                        <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineLimit={1}>
                          {maskIdentity(q.user, settings.privacyMask)}
                        </Text>
                      ) : null}
                    </VStack>

                    {q.hasRealWindows ? (
                      <QuotaHealthPill
                        remainingPercent={primary.remainingPercent}
                        isExhausted={q.isExhausted}
                        paletteId={settings.palette}
                      />
                    ) : isBalanceCard ? (
                      <StatusPill
                        label="余额制"
                        color={theme.accent}
                        background={theme.accentSoft}
                      />
                    ) : (
                      <StatusPill
                        label="订阅有效"
                        color={theme.sage}
                        background={theme.sageSoft}
                      />
                    )}

                    <Button
                      buttonStyle="plain"
                      fixedSize={{ horizontal: true, vertical: false }}
                      action={() => {
                        hapticLight()
                        props.onTogglePin(q.key)
                      }}
                    >
                      <Image
                        systemName={q.pinned ? "pin.fill" : "pin"}
                        font={13}
                        foregroundStyle={q.pinned ? theme.accent : theme.inkMuted}
                        padding={4}
                      />
                    </Button>
                  </HStack>

                  {/* 卡片主体：有真实窗显圆环+液位，余额/纯订阅显聚焦大读数 */}
                  {q.hasRealWindows ? (
                    <HStack alignment="center" spacing={14} frame={{ maxWidth: "infinity" }}>
                      <ProgressRing
                        fraction={primary.remainingPercent / 100}
                        size={56}
                        lineWidth={5.5}
                        color={ringColor}
                        trackColor={theme.track}
                      >
                        <Text
                          font={13.5}
                          fontDesign="rounded"
                          fontWeight="bold"
                          foregroundStyle={theme.inkPrimary}
                          monospacedDigit={true}
                          contentTransition="numericText"
                        >
                          {`${Math.round(primary.remainingPercent)}%`}
                        </Text>
                      </ProgressRing>

                      <VStack alignment="leading" spacing={9} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                        {secondaryWindows.map((win, wIdx) => {
                          const wColor = quotaHealthColor(
                            win.remainingPercent,
                            win.remainingPercent <= 0,
                            theme
                          )
                          return (
                            <VStack key={`${win.name}-${wIdx}`} alignment="leading" spacing={4} frame={{ maxWidth: "infinity" }}>
                              <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                                <Text
                                  font={Type.subhead}
                                  fontWeight="medium"
                                  foregroundStyle={theme.inkSecondary}
                                  lineLimit={1}
                                >
                                  {win.displayName}
                                </Text>
                                <Spacer />
                                <Text
                                  font={Type.caption}
                                  fontWeight="semibold"
                                  foregroundStyle={theme.inkPrimary}
                                  monospacedDigit={true}
                                  lineLimit={1}
                                >
                                  {win.displayValue || `${Math.round(win.remainingPercent)}%`}
                                </Text>
                              </HStack>
                              <FluidBar
                                fraction={win.remainingPercent / 100}
                                color={wColor}
                                trackColor={theme.track}
                                height={5.5}
                              />
                            </VStack>
                          )
                        })}
                      </VStack>
                    </HStack>
                  ) : (
                    <HStack
                      alignment="center"
                      spacing={12}
                      padding={{ horizontal: 13, vertical: 11 }}
                      background={
                        <RoundedRectangle
                          cornerRadius={Radius.inner}
                          style="continuous"
                          fill={theme.surfaceElevated}
                        />
                      }
                      frame={{ maxWidth: "infinity" }}
                    >
                      <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                        <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineLimit={1}>
                          {isBalanceCard ? "估算可用余额" : "账号权益状态"}
                        </Text>
                        <Text
                          font={isBalanceCard ? Type.metric : Type.stat}
                          fontDesign="rounded"
                          fontWeight="bold"
                          foregroundStyle={theme.inkPrimary}
                          monospacedDigit={true}
                          minScaleFactor={0.82}
                          lineLimit={1}
                        >
                          {isBalanceCard ? q.balanceText : q.plan ? `${q.plan} 生效中` : "订阅有效"}
                        </Text>
                      </VStack>
                      {isSubscriptionOnly && q.until ? (
                        <Text
                          font={Type.caption}
                          foregroundStyle={theme.inkSecondary}
                          monospacedDigit={true}
                          fixedSize={{ horizontal: true, vertical: false }}
                        >
                          {`至 ${q.until.slice(0, 10)}`}
                        </Text>
                      ) : null}
                    </HStack>
                  )}

                  {/* 底部时间与重置卡信息 */}
                  <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                    <HStack spacing={5} alignment="center">
                      <Image systemName="clock" font={11} foregroundStyle={theme.inkMuted} />
                      <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true} lineLimit={1}>
                        {isBalanceCard
                          ? "按量扣减 · 无固定重置窗"
                          : isSubscriptionOnly && q.until
                          ? `有效期至 ${q.until.slice(0, 10)}`
                          : formatCountdown(primary.resetSecs, primary.resetsAt)}
                      </Text>
                    </HStack>
                    <Spacer />
                    {q.resetCardsCount > 0 ? (
                      <Text
                        font={Type.micro}
                        fontWeight="semibold"
                        foregroundStyle={theme.accent}
                        monospacedDigit={true}
                        padding={{ horizontal: 7, vertical: 2.5 }}
                        background={<Capsule fill={theme.accentSoft} />}
                      >
                        {`重置卡 ×${q.resetCardsCount}`}
                      </Text>
                    ) : (
                      <HStack spacing={3} alignment="center">
                        <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
                          {q.hasRealWindows ? "45天曲线" : "账号详情"}
                        </Text>
                        <Image systemName="chevron.right" font={10} foregroundStyle={theme.inkMuted} />
                      </HStack>
                    )}
                  </HStack>
                </GlassCard>
              </Button>
            )
          })}
        </VStack>
      )}
    </VStack>
  )
}
