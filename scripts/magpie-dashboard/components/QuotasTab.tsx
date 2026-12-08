import {
  Button,
  Capsule,
  HStack,
  Image,
  Picker,
  Section,
  Spacer,
  Text,
  VStack,
  useMemo,
  useState,
  type CommonViewProps,
} from "scripting"
import type { DashboardSnapshot, MagpieSettings, NormalizedQuotaCard } from "../models/types"
import { formatCountdown, maskIdentity, relativeTimeText, subscriptionStatus } from "../utils/format"
import { hapticLight, hapticSelection } from "../utils/motion"
import { remainingQuotaColor, SystemTint, Type } from "../utils/theme"
import { QuietEmptyState, QuotaHealthPill, QuotaProgressBar } from "./Primitives"
import { ProviderIcon, providerCardFill } from "./ProviderIcon"
import { insetListRowProps, SurfaceCard } from "./Surface"

type Filter = "all" | "attention" | "pinned"

export function QuotasTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  namespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  busyAction: string | null
  onOpenQuota: (quota: NormalizedQuotaCard, source: string) => void
  onTogglePin: (quotaKey: string) => void
  onRefreshSingleQuota: (quota: NormalizedQuotaCard) => void
  onRefreshAllQuotas: () => void
}) {
  const { snapshot, settings, namespace, busyAction } = props
  const [filter, setFilter] = useState<Filter>("all")
  const [limit, setLimit] = useState(20)

  const realQuotas = useMemo(() => snapshot.quotas.filter((q) => q.hasRealWindows), [snapshot.quotas])
  const attention = useMemo(() => realQuotas.filter((q) => q.worstRemainingPercent <= 40), [realQuotas])
  const avgPct = useMemo(
    () =>
      realQuotas.length
        ? Math.round(realQuotas.reduce((sum, q) => sum + q.worstRemainingPercent, 0) / realQuotas.length)
        : null,
    [realQuotas]
  )

  const visible = useMemo(() => {
    if (filter === "attention") return attention
    if (filter === "pinned") return snapshot.quotas.filter((q) => q.pinned)
    return snapshot.quotas
  }, [filter, attention, snapshot.quotas])

  return (
    <>
      <Section
        header={
          <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
            <Text>
              {`${snapshot.quotas.length} 个账号${avgPct !== null ? ` · 均余 ${avgPct}%` : ""}${attention.length ? ` · ${attention.length} 预警` : ""}`}
            </Text>
          </HStack>
        }
      >
        <VStack {...insetListRowProps()}>
          <Picker
            title="筛选账号"
            pickerStyle="segmented"
            value={filter}
            onChanged={(next: string) => {
              hapticSelection()
              setFilter(next as Filter)
              setLimit(20)
            }}
          >
            <Text tag="all">{`全部 (${snapshot.quotas.length})`}</Text>
            <Text tag="attention">{`需关注 (${attention.length})`}</Text>
            <Text tag="pinned">已置顶</Text>
          </Picker>
        </VStack>
      </Section>

      <Section
        footer={
          snapshot.quotas.length > 0 && !snapshot.isDemo ? (
            <Button
              title={busyAction === "refresh-all-quotas" ? "正在向供应商同步..." : `立即同步前 ${Math.min(8, snapshot.quotas.length)} 个账号`}
              systemImage="arrow.triangle.2.circlepath"
              disabled={Boolean(busyAction)}
              action={props.onRefreshAllQuotas}
            />
          ) : undefined
        }
      >
        {visible.length > 0 ? (
          visible.slice(0, limit).map((quota) => {
            const source = `quota-card:${quota.key}`
            return (
              <VStack
                key={quota.key}
                {...insetListRowProps()}
                swipeActions={{
                  edge: "trailing",
                  allowsFullSwipe: false,
                  actions: [
                    <Button
                      key="pin"
                      title={quota.pinned ? "取消置顶" : "置顶"}
                      systemImage={quota.pinned ? "pin.slash" : "pin"}
                      tint={SystemTint.accent}
                      action={() => {
                        hapticLight()
                        props.onTogglePin(quota.key)
                      }}
                    />,
                    ...(!snapshot.isDemo
                      ? [
                          <Button
                            key="refresh"
                            title="刷新"
                            systemImage="arrow.clockwise"
                            tint={SystemTint.info}
                            disabled={Boolean(busyAction)}
                            action={() => {
                              hapticLight()
                              props.onRefreshSingleQuota(quota)
                            }}
                          />,
                        ]
                      : []),
                  ],
                }}
              >
                <Button
                  buttonStyle="plain"
                  action={() => props.onOpenQuota(quota, source)}
                  matchedTransitionSource={namespace ? { namespace, id: source } : undefined}
                >
                  <MultiWindowQuotaCard quota={quota} privacy={settings.privacyMask} />
                </Button>
              </VStack>
            )
          })
        ) : (
          <QuietEmptyState
            title={filter === "pinned" ? "暂无置顶账号" : filter === "attention" ? "所有账号余量健康" : "暂无订阅额度"}
            systemImage={filter === "pinned" ? "pin" : "gauge.with.dots.needle.67percent"}
            message={
              filter === "pinned"
                ? "左滑账号卡片或进入详情页即可置顶常用账号。"
                : filter === "attention"
                  ? "剩余额度低于 40% 的账号会自动聚合在此。"
                  : "在 Magpie 接入账号后下拉刷新即可查看。"
            }
          />
        )}

        {visible.length > limit ? (
          <Button title={`展开更多（剩余 ${visible.length - limit} 项）`} action={() => setLimit((c) => c + 20)} />
        ) : null}
      </Section>
    </>
  )
}

function MultiWindowQuotaCard({ quota, privacy }: { quota: NormalizedQuotaCard; privacy: boolean }) {
  const primary = quota.primaryWindow
  const displayWindows = quota.hasRealWindows ? quota.windows.slice(0, 3) : []

  return (
    <SurfaceCard fill={providerCardFill(quota.provider, quota.icon)} spacing={11} padding={14}>
      {/* Card Header */}
      <HStack spacing={10} alignment="center" frame={{ maxWidth: "infinity" }}>
        <ProviderIcon id={quota.provider} icon={quota.icon} name={quota.name} size={38} />
        <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
          <HStack spacing={6} alignment="center">
            <Text font={Type.title} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
              {quota.name}
            </Text>
            {quota.plan ? (
              <Text
                font={10.5}
                fontWeight="semibold"
                foregroundStyle="secondaryLabel"
                padding={{ horizontal: 6, vertical: 2 }}
                background={<Capsule fill={SystemTint.badgeBg} />}
                lineLimit={1}
                fixedSize={{ horizontal: true, vertical: false }}
              >
                {quota.plan}
              </Text>
            ) : null}
          </HStack>
          {quota.user ? (
            <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>
              {maskIdentity(quota.user, privacy)}
            </Text>
          ) : null}
        </VStack>
        {quota.pinned ? <Image systemName="pin.fill" font={12} foregroundStyle={SystemTint.accent} /> : null}
        {quota.hasRealWindows ? (
          <QuotaHealthPill remainingPercent={primary.remainingPercent} isExhausted={quota.isExhausted} />
        ) : null}
        <Image systemName="chevron.right" font={11} foregroundStyle="secondaryLabel" />
      </HStack>

      {/* Multi-Window Progress Rows */}
      {quota.hasRealWindows ? (
        <VStack spacing={8} frame={{ maxWidth: "infinity" }}>
          {displayWindows.map((win, idx) => {
            const pct = Math.round(win.remainingPercent)
            const color = remainingQuotaColor(pct, win.remainingPercent <= 0)
            return (
              <VStack key={`${win.name}-${idx}`} spacing={4} frame={{ maxWidth: "infinity" }}>
                <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
                  <Text font={Type.caption} fontWeight="medium" foregroundStyle="label" lineLimit={1}>
                    {win.displayName}
                  </Text>
                  <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
                    {win.overLimit ? "已超限" : formatCountdown(win.resetSecs, win.resetsAt)}
                  </Text>
                  <Spacer />
                  <Text font={Type.subhead} fontWeight="semibold" fontDesign="rounded" foregroundStyle={color} monospacedDigit={true} lineLimit={1}>
                    {win.displayValue || `${pct}%`}
                  </Text>
                </HStack>
                <QuotaProgressBar fraction={win.remainingPercent / 100} remainingPercent={win.remainingPercent} isExhausted={win.remainingPercent <= 0} />
              </VStack>
            )
          })}
        </VStack>
      ) : (
        <HStack alignment="firstTextBaseline" spacing={8} frame={{ maxWidth: "infinity" }}>
          <Text font={Type.metric} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} foregroundStyle="label">
            {quota.balanceText || quota.plan || "暂无额度"}
          </Text>
          <Text font={Type.caption} foregroundStyle="secondaryLabel">
            {quota.balanceText ? "可用余额 · 按量扣减" : subscriptionStatus(quota.until)}
          </Text>
          <Spacer />
        </HStack>
      )}

      {/* Footer Meta */}
      {(quota.resetCardsCount > 0 || quota.readAt) ? (
        <HStack spacing={8} alignment="center" frame={{ maxWidth: "infinity" }}>
          {quota.resetCardsCount > 0 ? (
            <HStack spacing={4} alignment="center">
              <Image systemName="arrow.counterclockwise.circle.fill" font={11} foregroundStyle={SystemTint.accent} />
              <Text font={Type.micro} fontWeight="medium" foregroundStyle={SystemTint.accent}>
                {`重置卡 ×${quota.resetCardsCount}`}
              </Text>
            </HStack>
          ) : null}
          <Spacer />
          {quota.readAt ? (
            <Text font={Type.micro} foregroundStyle="secondaryLabel">
              {`同步于 ${relativeTimeText(quota.readAt)}`}
            </Text>
          ) : null}
        </HStack>
      ) : null}
    </SurfaceCard>
  )
}
