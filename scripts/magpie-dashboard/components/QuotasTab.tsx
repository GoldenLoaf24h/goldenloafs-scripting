import {
  Button,
  Capsule,
  HStack,
  Image,
  Menu,
  Picker,
  Section,
  Spacer,
  Text,
  VStack,
  useMemo,
  useState,
  type CommonViewProps,
} from "scripting"
import type { DashboardSnapshot, MagpieSettings, NormalizedQuotaCard, QuotaSortMode } from "../models/types"
import { formatCountdown, maskIdentity, relativeTimeText, subscriptionStatus } from "../utils/format"
import { hapticLight, hapticSelection, Motion, runWithSpring } from "../utils/motion"
import { groupQuotasByProvider, QUOTA_SORT_LABELS, quotaUrgencyLabel } from "../utils/scoring"
import { remainingQuotaColor, SystemTint, Type } from "../utils/theme"
import { QuietEmptyState, QuotaHealthPill, QuotaProgressBar } from "./Primitives"
import { ProviderIcon, providerCardFill } from "./ProviderIcon"
import { Hairline, insetListRowProps, SurfaceCard } from "./Surface"

type Filter = "all" | "attention" | "pinned"

const SORT_OPTIONS: QuotaSortMode[] = ["abundant", "urgent", "pinned", "name"]

export function QuotasTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  namespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  busyAction: string | null
  onChangeSortMode: (mode: QuotaSortMode) => void
  onOpenQuota: (quota: NormalizedQuotaCard, source: string) => void
  onTogglePin: (quotaKey: string) => void
  onRefreshSingleQuota: (quota: NormalizedQuotaCard) => void
  onRefreshAllQuotas: () => void
}) {
  const { snapshot, settings, namespace, busyAction } = props
  const [filter, setFilter] = useState<Filter>("all")
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null)
  const [showAllGroups, setShowAllGroups] = useState(false)

  const discAnim = Motion.disclosure()
  const drawerTransition = Motion.drawerTransition()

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

  const providerGroups = useMemo(
    () => groupQuotasByProvider(visible, settings.quotaSortMode),
    [visible, settings.quotaSortMode]
  )
  const displayedGroups = showAllGroups ? providerGroups : providerGroups.slice(0, 12)

  return (
    <>
      <Section
        header={
          <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
            <Text>
              {`${providerGroups.length} 家 · ${snapshot.quotas.length} 账号${avgPct !== null ? ` · 均余 ${avgPct}%` : ""}`}
            </Text>
            <Spacer />
            <Menu
              label={
                <HStack
                  spacing={4}
                  alignment="center"
                  padding={{ horizontal: 8, vertical: 3 }}
                  background={<Capsule fill={SystemTint.accent} opacity={0.13} />}
                >
                  <Image systemName="arrow.up.arrow.down" font={9.5} foregroundStyle={SystemTint.accent} />
                  <Text font={Type.micro} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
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
                    runWithSpring(() => props.onChangeSortMode(mode), Motion.heroSpring())
                  }}
                />
              ))}
            </Menu>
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
              runWithSpring(() => {
                setFilter(next as Filter)
                setExpandedGroupKey(null)
              }, discAnim)
            }}
          >
            <Text tag="all">{`全部 (${snapshot.quotas.length})`}</Text>
            <Text tag="attention">{`需关注 (${attention.length})`}</Text>
            <Text tag="pinned">已置顶</Text>
          </Picker>
        </VStack>
      </Section>

      <Section
        header={
          <HStack>
            <Text>按提供商归类 · 轻点展开，点账号进详情</Text>
            <Spacer />
          </HStack>
        }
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
        {displayedGroups.length > 0 ? (
          <VStack
            {...insetListRowProps()}
            spacing={10}
            animation={discAnim ? { animation: discAnim, value: `${expandedGroupKey ?? "none"}:${showAllGroups}:${settings.quotaSortMode}` } : undefined}
          >
            {displayedGroups.map((grp, grpIdx) => {
              const open = expandedGroupKey === grp.groupKey
              const isAllExhausted = grp.hasRealWindows && grp.exhaustedCount === grp.accounts.filter((a) => a.hasRealWindows).length
              const grpColor = grp.hasRealWindows
                ? remainingQuotaColor(grp.avgRemainingPercent, isAllExhausted)
                : SystemTint.accent
              const firstAccount = grp.accounts[0]

              return (
                <SurfaceCard
                  key={grp.groupKey}
                  fill={providerCardFill(grp.providerId, grp.icon)}
                  padding={14}
                  spacing={0}
                >
                  {/* Provider Group Header (Tap to silky-expand 120Hz accordion) */}
                  <Button
                    buttonStyle="plain"
                    action={() => {
                      hapticSelection()
                      runWithSpring(
                        () => setExpandedGroupKey((cur: string | null) => (cur === grp.groupKey ? null : grp.groupKey)),
                        discAnim
                      )
                    }}
                  >
                    <VStack alignment="leading" spacing={9} frame={{ maxWidth: "infinity" }}>
                      <HStack spacing={10} alignment="center" frame={{ maxWidth: "infinity" }}>
                        <ProviderIcon id={grp.providerId} icon={grp.icon} name={grp.displayName} size={38} />
                        <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                          <HStack spacing={6} alignment="center">
                            <Text font={Type.title} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
                              {grp.displayName}
                            </Text>
                            <Text
                              font={10}
                              fontWeight="semibold"
                              monospacedDigit={true}
                              foregroundStyle={SystemTint.accent}
                              padding={{ horizontal: 6, vertical: 2 }}
                              background={<Capsule fill={SystemTint.accent} opacity={0.14} />}
                              fixedSize={{ horizontal: true, vertical: false }}
                            >
                              {`${grp.accounts.length} 账号`}
                            </Text>
                            {grp.anyPinned ? <Image systemName="pin.fill" font={11} foregroundStyle={SystemTint.accent} /> : null}
                          </HStack>
                          <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                            {grp.hasRealWindows
                              ? grp.accounts.length > 1
                                ? `均余 ${grp.avgRemainingPercent}% · 最高 ${grp.maxRemainingPercent}%${grp.exhaustedCount > 0 ? ` · ${grp.exhaustedCount} 耗尽` : ""}`
                                : `${firstAccount.plan || "订阅"}${firstAccount.user ? ` · ${maskIdentity(firstAccount.user, settings.privacyMask)}` : ""}`
                              : firstAccount.balanceText || firstAccount.plan || subscriptionStatus(firstAccount.until)}
                          </Text>
                        </VStack>

                        {grp.hasRealWindows ? (
                          <QuotaHealthPill remainingPercent={grp.avgRemainingPercent} isExhausted={isAllExhausted} />
                        ) : null}

                        <Image
                          systemName="chevron.down"
                          font={11.5}
                          fontWeight="semibold"
                          foregroundStyle={open ? SystemTint.accent : "tertiaryLabel"}
                          rotationEffect={open ? 180 : 0}
                          animation={discAnim ? { animation: discAnim, value: open } : undefined}
                        />
                      </HStack>

                      {grp.hasRealWindows ? (
                        <QuotaProgressBar
                          fraction={grp.avgRemainingPercent / 100}
                          remainingPercent={grp.avgRemainingPercent}
                          isExhausted={isAllExhausted}
                          tint={grpColor}
                          height={5.5}
                          delayMs={Math.min(240, grpIdx * 36)}
                        />
                      ) : null}
                    </VStack>
                  </Button>

                  {/* Silky Expanded Account Drawer — Tap any account to Hero-Zoom into QuotaDetailSheet */}
                  {open ? (
                    <VStack
                      alignment="leading"
                      spacing={8}
                      padding={{ top: 11, bottom: 2 }}
                      frame={{ maxWidth: "infinity", alignment: "leading" }}
                      transition={drawerTransition}
                      clipped={true}
                    >
                      <Hairline />
                      {grp.accounts.map((quota, subIdx) => {
                        const primary = quota.primaryWindow
                        const pct = Math.round(primary.remainingPercent)
                        const color = remainingQuotaColor(pct, quota.isExhausted)
                        const urgency = quotaUrgencyLabel(quota)
                        const source = `quota-card:${quota.key}`
                        const accountTitle = quota.user
                          ? maskIdentity(quota.user, settings.privacyMask)
                          : quota.plan || `账号 #${subIdx + 1}`

                        return (
                          <Button
                            key={quota.key}
                            buttonStyle="plain"
                            matchedTransitionSource={namespace ? { namespace, id: source } : undefined}
                            action={() => {
                              hapticLight()
                              props.onOpenQuota(quota, source)
                            }}
                            contextMenu={{
                              menuItems: (
                                <>
                                  <Button
                                    title="查看额度详情"
                                    systemImage="chart.xyaxis.line"
                                    action={() => {
                                      hapticLight()
                                      props.onOpenQuota(quota, source)
                                    }}
                                  />
                                  <Button
                                    title={quota.pinned ? "取消置顶" : "置顶该账号"}
                                    systemImage={quota.pinned ? "pin.slash" : "pin"}
                                    action={() => {
                                      hapticLight()
                                      props.onTogglePin(quota.key)
                                    }}
                                  />
                                  {!snapshot.isDemo ? (
                                    <Button
                                      title="立即刷新该账号"
                                      systemImage="arrow.clockwise"
                                      disabled={Boolean(busyAction)}
                                      action={() => {
                                        hapticLight()
                                        props.onRefreshSingleQuota(quota)
                                      }}
                                    />
                                  ) : null}
                                </>
                              ),
                            }}
                          >
                            <VStack
                              alignment="leading"
                              spacing={5}
                              padding={{ horizontal: 10, vertical: 8 }}
                              frame={{ maxWidth: "infinity", alignment: "leading" }}
                              background={<Capsule fill={SystemTint.badgeBg} opacity={0.01} />}
                            >
                              <HStack alignment="center" spacing={7} frame={{ maxWidth: "infinity" }}>
                                <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                                  <HStack spacing={5} alignment="center">
                                    <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                                      {accountTitle}
                                    </Text>
                                    {quota.plan ? (
                                      <Text
                                        font={9.5}
                                        fontWeight="medium"
                                        foregroundStyle="secondaryLabel"
                                        padding={{ horizontal: 5, vertical: 1.5 }}
                                        background={<Capsule fill={SystemTint.badgeBg} />}
                                        lineLimit={1}
                                      >
                                        {quota.plan}
                                      </Text>
                                    ) : null}
                                    {quota.pinned ? <Image systemName="pin.fill" font={10} foregroundStyle={SystemTint.accent} /> : null}
                                  </HStack>
                                  <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                                    {quota.hasRealWindows
                                      ? `${primary.displayName} · ${primary.overLimit ? "已超限" : formatCountdown(primary.resetSecs, primary.resetsAt)}${quota.readAt ? ` · ${relativeTimeText(quota.readAt)}` : ""}`
                                      : quota.balanceText
                                        ? `余额 ${quota.balanceText} · 按量扣减`
                                        : subscriptionStatus(quota.until)}
                                  </Text>
                                </VStack>

                                {quota.hasRealWindows ? (
                                  <VStack alignment="trailing" spacing={1}>
                                    <Text font={Type.subhead} fontWeight="bold" fontDesign="rounded" foregroundStyle={color} monospacedDigit={true}>
                                      {primary.displayValue || `${pct}%`}
                                    </Text>
                                    {urgency ? (
                                      <Text font={9} fontWeight="semibold" foregroundStyle={color}>
                                        {urgency}
                                      </Text>
                                    ) : null}
                                  </VStack>
                                ) : null}

                                <Image systemName="chevron.right" font={10.5} foregroundStyle="tertiaryLabel" />
                              </HStack>

                              {quota.hasRealWindows ? (
                                <QuotaProgressBar
                                  fraction={primary.remainingPercent / 100}
                                  remainingPercent={primary.remainingPercent}
                                  isExhausted={quota.isExhausted}
                                  height={4}
                                  delayMs={subIdx * 36}
                                />
                              ) : null}
                            </VStack>
                          </Button>
                        )
                      })}
                    </VStack>
                  ) : null}
                </SurfaceCard>
              )
            })}

            {providerGroups.length > 12 ? (
              <Button
                buttonStyle="plain"
                action={() => {
                  hapticSelection()
                  runWithSpring(() => setShowAllGroups((v: boolean) => !v), discAnim)
                }}
              >
                <SurfaceCard padding={11} alignment="center">
                  <HStack spacing={5} alignment="center" frame={{ maxWidth: "infinity" }}>
                    <Spacer />
                    <Text font={Type.caption} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
                      {showAllGroups ? "收起其余提供商" : `展开全部 ${providerGroups.length} 家提供商`}
                    </Text>
                    <Image
                      systemName="chevron.down"
                      font={10}
                      foregroundStyle={SystemTint.accent}
                      rotationEffect={showAllGroups ? 180 : 0}
                    />
                    <Spacer />
                  </HStack>
                </SurfaceCard>
              </Button>
            ) : null}
          </VStack>
        ) : (
          <QuietEmptyState
            title={filter === "pinned" ? "暂无置顶账号" : filter === "attention" ? "所有账号余量健康" : "暂无订阅额度"}
            systemImage={filter === "pinned" ? "pin" : "gauge.with.dots.needle.67percent"}
            message={
              filter === "pinned"
                ? "长按展开后的账号行或进入详情页即可置顶常用账号。"
                : filter === "attention"
                  ? "剩余额度低于 40% 的账号会自动聚合在此。"
                  : "在 Magpie 接入账号后下拉刷新即可查看。"
            }
          />
        )}
      </Section>
    </>
  )
}
