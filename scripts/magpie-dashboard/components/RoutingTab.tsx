import {
  Button,
  Capsule,
  Circle,
  HStack,
  Image,
  LazyVGrid,
  Picker,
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
  MagpieProviderEntry,
  MagpieSettings,
  MagpieStateOption,
  NormalizedAgentControl,
  NormalizedCooldownItem,
  NormalizedTraceItem,
  RoutingSegmentId,
} from "../models/types"
import { providerFirstModel } from "../services/magpie_client"
import {
  formatClockHHMMSS,
  formatCount,
  formatCountdown,
  formatLatency,
  formatMoney,
  formatTokensCompact,
  friendlyRoutingMode,
  maskIdentity,
  shortModelName,
} from "../utils/format"
import { hapticLight, hapticSelection, Motion, runWithSpring } from "../utils/motion"
import { groupProvidersByVendor } from "../utils/scoring"
import { adaptiveProminentButtonStyle, adaptiveSecondaryButtonStyle, SystemTint, Type } from "../utils/theme"
import { AgentModelPickerSheet } from "./AgentModelPickerSheet"
import { groupCandidatesByProvider, LiveRouteStage, mergeCandidateLadder } from "./LiveRouteStage"
import { QuietEmptyState, StatusDot, StatusPill } from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
import { Hairline, insetListRowProps, SurfaceCard } from "./Surface"

export interface GatewayControlProps {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  busyAction: string | null
  providerTestStatus: Record<string, { ok: boolean; message: string }>
  onOpenGroupDetail: (group: MagpieGroupEntry, source: string) => void
  onOpenProviderDetail: (provider: MagpieProviderEntry, source: string) => void
  onToggleGatewayPause: (pause: boolean) => void
  onLiftCooldown: (item: NormalizedCooldownItem) => void
  onSwitchAgentModel: (agent: NormalizedAgentControl, option: MagpieStateOption) => Promise<boolean>
  onRescanAgents: () => void
  onTestProvider: (providerId: string, model?: string) => void
}

/**
 * Reusable Gateway Control, Cooldowns, Agent Switcher, Routing Groups,
 * and Vendor-Grouped Expandable Provider Cards (shared by RoutingTab & ControlPortalView).
 */
export function GatewayControlSections(props: GatewayControlProps) {
  const { snapshot, settings, zoomNamespace } = props
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null)
  const [expandedVendorKey, setExpandedVendorKey] = useState<string | null>(null)
  const [showAllVendors, setShowAllVendors] = useState(false)

  const discAnim = Motion.disclosure()
  const drawerTransition = Motion.drawerTransition()

  const editingAgent = useMemo(
    () => snapshot.agents.find((a) => a.id === editingAgentId) || null,
    [snapshot.agents, editingAgentId]
  )

  const vendorGroups = useMemo(() => groupProvidersByVendor(snapshot.providers), [snapshot.providers])
  const shownVendors = showAllVendors ? vendorGroups : vendorGroups.slice(0, 12)

  return (
    <>
      {/* 网关总控 */}
      <Section header={<Text>远程网关总控</Text>}>
        <HStack
          alignment="center"
          spacing={10}
          sheet={{
            isPresented: Boolean(editingAgent),
            onChanged: (presented: boolean) => {
              if (!presented) setEditingAgentId(null)
            },
            content: editingAgent ? (
              <AgentModelPickerSheet
                agent={editingAgent}
                saving={Boolean(props.busyAction)}
                onSelect={async (agent, option) => {
                  const ok = await props.onSwitchAgentModel(agent, option)
                  if (ok) setEditingAgentId(null)
                }}
                onDismiss={() => setEditingAgentId(null)}
              />
            ) : (
              <VStack />
            ),
          }}
        >
          <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <Text font={Type.title} fontWeight="semibold">
              网关转发状态
            </Text>
            <Text font={Type.caption} foregroundStyle="secondaryLabel">
              {snapshot.gatewayPaused
                ? "当前已暂停所有 Agent 流量转发"
                : snapshot.gatewayRunning
                  ? "所有已接入 Agent 正常通过网关转发"
                  : "网关离线或状态未知"}
            </Text>
          </VStack>
          <StatusPill
            label={snapshot.gatewayPaused ? "已暂停" : snapshot.gatewayRunning ? "运行中" : "未知"}
            color={snapshot.gatewayPaused || !snapshot.gatewayRunning ? SystemTint.warn : SystemTint.good}
          />
        </HStack>

        <HStack spacing={10} padding={{ vertical: 4 }}>
          <Button
            buttonStyle={adaptiveProminentButtonStyle()}
            tint={snapshot.gatewayPaused ? SystemTint.good : SystemTint.warn}
            disabled={Boolean(props.busyAction) || snapshot.isDemo || !snapshot.gatewayMine}
            frame={{ maxWidth: "infinity" }}
            action={() => {
              hapticLight()
              props.onToggleGatewayPause(!snapshot.gatewayPaused)
            }}
          >
            <HStack spacing={5} alignment="center" frame={{ maxWidth: "infinity" }}>
              <Image systemName={snapshot.gatewayPaused ? "play.fill" : "pause.fill"} font={13} />
              <Text font={Type.subhead} fontWeight="semibold">
                {snapshot.gatewayPaused ? "恢复转发" : "暂停转发"}
              </Text>
            </HStack>
          </Button>

          <Button
            buttonStyle={adaptiveSecondaryButtonStyle()}
            disabled={Boolean(props.busyAction) || snapshot.isDemo}
            frame={{ maxWidth: "infinity" }}
            action={() => {
              hapticLight()
              props.onRescanAgents()
            }}
          >
            <HStack spacing={5} alignment="center" frame={{ maxWidth: "infinity" }}>
              <Image systemName="arrow.triangle.2.circlepath" font={13} />
              <Text font={Type.subhead} fontWeight="semibold">
                {props.busyAction === "rescan-agents" ? "扫描中..." : "重扫 Agent"}
              </Text>
            </HStack>
          </Button>
        </HStack>
      </Section>

      {/* 冷却通道 */}
      <Section
        header={
          <HStack>
            <Text>冷却通道管理</Text>
            <Spacer />
            <Text font={Type.micro} foregroundStyle="secondaryLabel">
              {snapshot.cooldowns.length > 0 ? `${snapshot.cooldowns.length} 个冷却中` : "全部畅通"}
            </Text>
          </HStack>
        }
      >
        {snapshot.cooldowns.length === 0 ? (
          <HStack spacing={8} alignment="center">
            <Image systemName="checkmark.circle.fill" font={16} foregroundStyle={SystemTint.good} />
            <Text font={Type.subhead} foregroundStyle="secondaryLabel">
              当前没有处于限流冷却的账号或密钥
            </Text>
          </HStack>
        ) : (
          snapshot.cooldowns.map((cd, idx) => (
            <HStack key={`${cd.key}-${idx}`} alignment="center" spacing={10}>
              <ProviderIcon id={cd.providerId} icon={cd.providerIcon} name={cd.providerName} size={28} />
              <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                <Text font={Type.subhead} fontWeight="semibold" lineLimit={1}>
                  {`${cd.providerName} · ${maskIdentity(cd.subject, settings.privacyMask)}`}
                </Text>
                <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                  {[cd.model ? shortModelName(cd.model) : "", cd.reason, cd.until ? formatCountdown(undefined, cd.until) : ""]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </VStack>
              <Button
                buttonStyle="bordered"
                tint={SystemTint.warn}
                disabled={Boolean(props.busyAction) || snapshot.isDemo}
                action={() => {
                  hapticLight()
                  props.onLiftCooldown(cd)
                }}
              >
                <Text font={Type.caption} fontWeight="semibold">
                  {props.busyAction === `unrest:${cd.key}` ? "放行中" : "解除"}
                </Text>
              </Button>
            </HStack>
          ))
        )}
      </Section>

      {/* Agent 模型切换 */}
      <Section header={<Text>Agent 模型远程切换</Text>}>
        {snapshot.agents.length === 0 ? (
          <QuietEmptyState
            systemImage="cpu"
            title="未检测到已配置的 Agent"
            message="在桌面端使用 Magpie 接入 Claude Code / Codex 后，可在此远程切换模型。"
          />
        ) : (
          snapshot.agents.map((ag) => (
            <Button
              key={ag.id}
              buttonStyle="plain"
              disabled={Boolean(props.busyAction) || snapshot.isDemo || ag.availableOptions.length === 0}
              action={() => {
                hapticLight()
                setEditingAgentId(ag.id)
              }}
            >
              <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
                <ProviderIcon id={ag.id} icon={ag.icon} name={ag.name} size={28} />
                <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                  <HStack spacing={6} alignment="center">
                    <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                      {ag.name}
                    </Text>
                    <Circle fill={ag.wired ? SystemTint.good : "secondaryLabel"} frame={{ width: 6, height: 6 }} />
                  </HStack>
                  <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>
                    {shortModelName(ag.currentModelLabel || ag.currentModelValue)}
                  </Text>
                </VStack>
                {ag.availableOptions.length > 0 ? (
                  <HStack spacing={3} alignment="center">
                    <Text font={Type.caption} fontWeight="medium" foregroundStyle={SystemTint.accent}>
                      切换
                    </Text>
                    <Image systemName="chevron.right" font={11} foregroundStyle="secondaryLabel" />
                  </HStack>
                ) : (
                  <Text font={Type.caption} foregroundStyle="secondaryLabel">
                    只读
                  </Text>
                )}
              </HStack>
            </Button>
          ))
        )}
      </Section>

      {/* 智能路由组（点击缩放进入二级成员顺位页） */}
      {snapshot.groups.length > 0 ? (
        <Section header={<Text>{`智能路由组 (${snapshot.groups.length}) · 轻点查看顺位`}</Text>}>
          {snapshot.groups.map((grp) => {
            const total = grp.memberInfo?.length || grp.members?.length || 0
            const ready = grp.memberInfo ? grp.memberInfo.filter((m) => m.ready !== false).length : total
            const source = `group-card:${grp.id}`
            return (
              <Button
                key={grp.id}
                buttonStyle="plain"
                matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: source } : undefined}
                action={() => {
                  hapticLight()
                  props.onOpenGroupDetail(grp, source)
                }}
              >
                <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
                  <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                    <HStack spacing={6} alignment="center">
                      <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                        {grp.name}
                      </Text>
                      <Text
                        font={10.5}
                        foregroundStyle="secondaryLabel"
                        padding={{ horizontal: 6, vertical: 2 }}
                        background={<Capsule fill={SystemTint.badgeBg} />}
                        lineLimit={1}
                      >
                        {friendlyRoutingMode(grp.routing)}
                      </Text>
                    </HStack>
                    <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                      {`就绪 ${ready}/${total} 路${grp.rules && grp.rules.length > 0 ? ` · ${grp.rules.length} 条分流规则` : ""}`}
                    </Text>
                  </VStack>
                  <StatusDot color={grp.ready === false ? SystemTint.warn : SystemTint.good} size={7} />
                  <Image systemName="chevron.right" font={11} foregroundStyle="secondaryLabel" />
                </HStack>
              </Button>
            )
          })}
        </Section>
      ) : null}

      {/* 按提供商归类的可展开供应商卡片（单 VStack 驱动 120Hz 丝滑展开，点击条目进入详情页） */}
      {vendorGroups.length > 0 ? (
        <Section
          header={
            <HStack>
              <Text>{`提供商池 (${vendorGroups.length} 家 · ${snapshot.providers.length} 路)`}</Text>
              <Spacer />
              <Text font={Type.micro} foregroundStyle="secondaryLabel">
                轻点展开 · 点条目看详情
              </Text>
            </HStack>
          }
        >
          <VStack
            {...insetListRowProps()}
            spacing={8}
            animation={discAnim ? { animation: discAnim, value: `${expandedVendorKey ?? ""}:${showAllVendors}` } : undefined}
          >
            {shownVendors.map((grp) => {
              const isExpanded = expandedVendorKey === grp.groupKey
              const allOff = grp.offCount === grp.providers.length
              const statusTone = allOff
                ? "secondaryLabel"
                : grp.cooldownCount > 0
                  ? SystemTint.warn
                  : grp.readyCount > 0
                    ? SystemTint.good
                    : SystemTint.warn

              return (
                <SurfaceCard key={grp.groupKey} padding={12} spacing={isExpanded ? 10 : 0}>
                  {/* 卡片头：轻点丝滑展开/收起 */}
                  <Button
                    buttonStyle="plain"
                    action={() => {
                      hapticSelection()
                      runWithSpring(
                        () => setExpandedVendorKey((cur: string | null) => (cur === grp.groupKey ? null : grp.groupKey)),
                        discAnim
                      )
                    }}
                  >
                    <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
                      <ProviderIcon
                        id={grp.vendorId}
                        icon={grp.icon || snapshot.iconMap[grp.vendorId]}
                        name={grp.displayName}
                        size={30}
                      />
                      <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                        <HStack spacing={6} alignment="center">
                          <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                            {grp.displayName}
                          </Text>
                          {grp.providers.length > 1 ? (
                            <Text
                              font={9.5}
                              fontWeight="semibold"
                              foregroundStyle="secondaryLabel"
                              padding={{ horizontal: 5.5, vertical: 1.5 }}
                              background={<Capsule fill={SystemTint.badgeBg} />}
                              monospacedDigit={true}
                            >
                              {`${grp.providers.length} 账号`}
                            </Text>
                          ) : null}
                        </HStack>
                        <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                          {`就绪 ${grp.readyCount}/${grp.providers.length}${grp.totalModels > 0 ? ` · ${grp.totalModels} 模型` : ""}${grp.cooldownCount > 0 ? ` · ${grp.cooldownCount} 冷却` : ""}`}
                        </Text>
                      </VStack>
                      <StatusDot color={statusTone} size={7} />
                      <Image
                        systemName="chevron.down"
                        font={11}
                        foregroundStyle="tertiaryLabel"
                        rotationEffect={isExpanded ? 180 : 0}
                        animation={discAnim ? { animation: discAnim, value: isExpanded } : undefined}
                      />
                    </HStack>
                  </Button>

                  {/* 展开抽屉：每个账号支持一键测活 + 点击 Hero-Zoom 进入详情页 */}
                  {isExpanded ? (
                    <VStack spacing={8} transition={drawerTransition} clipped={true} frame={{ maxWidth: "infinity" }}>
                      <Hairline />
                      {grp.providers.map((prov, idx) => {
                        const res = props.providerTestStatus[prov.id]
                        const testing = props.busyAction === `test:${prov.id}`
                        const source = `provider-card:${prov.id}`
                        const modelCount = prov.models?.length || 0
                        const provSubtitle = res
                          ? res.message
                          : [
                              prov.off ? "已停用" : prov.ready === false ? "待配置" : "就绪",
                              prov.billingKind || prov.billing || "",
                              modelCount > 0 ? `${modelCount} 模型` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")

                        return (
                          <VStack key={prov.id} spacing={8} frame={{ maxWidth: "infinity" }}>
                            {idx > 0 ? <Hairline /> : null}
                            <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
                              <Button
                                buttonStyle="plain"
                                frame={{ maxWidth: "infinity", alignment: "leading" }}
                                matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: source } : undefined}
                                action={() => {
                                  hapticLight()
                                  props.onOpenProviderDetail(prov, source)
                                }}
                                contextMenu={{
                                  menuItems: (
                                    <>
                                      <Button
                                        title="查看供应商详情"
                                        systemImage="info.circle"
                                        action={() => props.onOpenProviderDetail(prov, source)}
                                      />
                                      <Button
                                        title="立即测活"
                                        systemImage="bolt.horizontal.circle"
                                        disabled={Boolean(props.busyAction) || snapshot.isDemo || prov.off === true}
                                        action={() => props.onTestProvider(prov.id, providerFirstModel(prov))}
                                      />
                                    </>
                                  ),
                                }}
                              >
                                <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                                  <StatusDot
                                    color={
                                      res
                                        ? res.ok
                                          ? SystemTint.good
                                          : SystemTint.danger
                                        : prov.off
                                          ? "secondaryLabel"
                                          : prov.ready === false
                                            ? SystemTint.warn
                                            : SystemTint.good
                                    }
                                    size={6}
                                  />
                                  <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                                    <Text font={Type.subhead} fontWeight="medium" foregroundStyle="label" lineLimit={1}>
                                      {prov.name || prov.id}
                                    </Text>
                                    <Text
                                      font={Type.micro}
                                      foregroundStyle={res ? (res.ok ? SystemTint.good : SystemTint.danger) : "secondaryLabel"}
                                      lineLimit={1}
                                    >
                                      {provSubtitle}
                                    </Text>
                                  </VStack>
                                  <Image systemName="chevron.right" font={10} foregroundStyle="tertiaryLabel" />
                                </HStack>
                              </Button>

                              <Button
                                buttonStyle="bordered"
                                tint={SystemTint.accent}
                                disabled={Boolean(props.busyAction) || snapshot.isDemo || prov.off === true}
                                action={() => {
                                  hapticLight()
                                  props.onTestProvider(prov.id, providerFirstModel(prov))
                                }}
                              >
                                <Text font={Type.micro} fontWeight="semibold">
                                  {testing ? "测活中" : "测活"}
                                </Text>
                              </Button>
                            </HStack>
                          </VStack>
                        )
                      })}
                    </VStack>
                  ) : null}
                </SurfaceCard>
              )
            })}

            {vendorGroups.length > 12 ? (
              <Button
                buttonStyle="plain"
                frame={{ maxWidth: "infinity" }}
                action={() => {
                  hapticSelection()
                  runWithSpring(() => setShowAllVendors((v: boolean) => !v), discAnim)
                }}
              >
                <HStack spacing={4} alignment="center" padding={{ vertical: 6 }} frame={{ maxWidth: "infinity" }}>
                  <Spacer />
                  <Text font={Type.caption} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
                    {showAllVendors ? "收起部分提供商" : `展开全部 ${vendorGroups.length} 家提供商`}
                  </Text>
                  <Image systemName={showAllVendors ? "chevron.up" : "chevron.down"} font={10} foregroundStyle={SystemTint.accent} />
                  <Spacer />
                </HStack>
              </Button>
            ) : null}
          </VStack>
        </Section>
      ) : null}
    </>
  )
}

export function RoutingTab(
  props: GatewayControlProps & {
    segment: RoutingSegmentId
    onChangeSegment: (segment: RoutingSegmentId) => void
    onOpenTraceDetail: (trace: NormalizedTraceItem, source: string) => void
    onOpenCandidatePool: (trace: NormalizedTraceItem, source: string) => void
    onOpenTraceStream: (source: string) => void
  }
) {
  const { snapshot, settings, segment, zoomNamespace } = props
  const [focusedTraceId, setFocusedTraceId] = useState<number | null>(null)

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
  const providerGroups = useMemo(() => groupCandidatesByProvider(stageCandidates), [stageCandidates])
  const previewTraces = useMemo(() => snapshot.traces.slice(0, 3), [snapshot.traces])

  return (
    <>
      <Section>
        <VStack {...insetListRowProps()}>
          <Picker
            title="路由视图"
            pickerStyle="segmented"
            value={segment}
            onChanged={(next: string) => {
              hapticSelection()
              runWithSpring(() => props.onChangeSegment(next as RoutingSegmentId), Motion.heroSpring())
            }}
          >
            <Text tag="trace">实时轨迹</Text>
            <Text tag="control">网关管控</Text>
          </Picker>
        </VStack>
      </Section>

      {segment === "trace" ? (
        <>
          {/* 1. 一屏核心：实时路由拓扑指挥舱 */}
          <Section>
            <VStack {...insetListRowProps()}>
              <LiveRouteStage
                snapshot={snapshot}
                settings={settings}
                trace={stageTrace}
                candidates={stageCandidates}
                isPinnedHistory={isPinnedHistory}
                activeInFlightCount={activeInFlightCount}
                zoomNamespace={zoomNamespace}
                onClearPinnedHistory={() => setFocusedTraceId(null)}
                onOpenTraceDetail={props.onOpenTraceDetail}
              />
            </VStack>

            {/* 2. 双栏二级菜单入口（无需长滚动，一键进入候选池 / 全部请求流） */}
            <VStack {...insetListRowProps()} padding={{ top: 10 }}>
              <LazyVGrid
                columns={[
                  { size: { type: "flexible", min: 0 }, spacing: 10 },
                  { size: { type: "flexible", min: 0 }, spacing: 10 },
                ]}
                spacing={10}
              >
                {/* 二级入口 A：按提供商合并的候选池 */}
                <Button
                  buttonStyle="plain"
                  disabled={!stageTrace}
                  matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "routing-pool-portal" } : undefined}
                  action={() => {
                    if (!stageTrace) return
                    hapticLight()
                    props.onOpenCandidatePool(stageTrace, "routing-pool-portal")
                  }}
                >
                  <SurfaceCard padding={13} spacing={8}>
                    <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                      <Text font={Type.caption} fontWeight="semibold" foregroundStyle="secondaryLabel">
                        供应商候选池
                      </Text>
                      <Spacer />
                      <Image systemName="chevron.right" font={10} foregroundStyle="tertiaryLabel" />
                    </HStack>
                    <HStack alignment="center" spacing={5}>
                      {providerGroups.slice(0, 3).map((grp) => (
                        <ProviderIcon
                          key={grp.groupKey}
                          id={grp.providerId}
                          icon={snapshot.iconMap[grp.providerId]}
                          name={grp.displayName}
                          size={22}
                        />
                      ))}
                      {providerGroups.length === 0 ? (
                        <Text font={Type.subhead} fontWeight="bold" foregroundStyle="secondaryLabel">—</Text>
                      ) : null}
                    </HStack>
                    <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                      {`${providerGroups.length} 家已合并 · 共 ${stageCandidates.length} 路`}
                    </Text>
                  </SurfaceCard>
                </Button>

                {/* 二级入口 B：完整请求流与筛选 */}
                <Button
                  buttonStyle="plain"
                  matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "routing-stream-portal" } : undefined}
                  action={() => {
                    hapticLight()
                    props.onOpenTraceStream("routing-stream-portal")
                  }}
                >
                  <SurfaceCard padding={13} spacing={8}>
                    <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                      <Text font={Type.caption} fontWeight="semibold" foregroundStyle="secondaryLabel">
                        全部请求轨迹
                      </Text>
                      <Spacer />
                      <Image systemName="chevron.right" font={10} foregroundStyle="tertiaryLabel" />
                    </HStack>
                    <HStack alignment="firstTextBaseline" spacing={5}>
                      <Text font={Type.metric} fontWeight="bold" fontDesign="rounded" foregroundStyle="label" monospacedDigit={true}>
                        {formatCount(snapshot.traceTotals.requests || snapshot.traces.length)}
                      </Text>
                      {activeInFlightCount > 0 ? (
                        <Text font={10} fontWeight="semibold" foregroundStyle={SystemTint.info} monospacedDigit={true}>
                          {`${activeInFlightCount} 进行中`}
                        </Text>
                      ) : null}
                    </HStack>
                    <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                      {`改路 ${snapshot.traceTotals.rerouted} · 异常 ${snapshot.traceTotals.errors}`}
                    </Text>
                  </SurfaceCard>
                </Button>
              </LazyVGrid>
            </VStack>
          </Section>

          {/* 3. 一屏底部：仅展示最新 3 条快捷预览 */}
          <Section
            header={
              <HStack>
                <Text>最新跳点预览</Text>
                <Spacer />
                <Button
                  buttonStyle="plain"
                  matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: "routing-stream-more" } : undefined}
                  action={() => {
                    hapticLight()
                    props.onOpenTraceStream("routing-stream-more")
                  }}
                >
                  <HStack spacing={3} alignment="center">
                    <Text font={Type.micro} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
                      {`全部 (${snapshot.traces.length})`}
                    </Text>
                    <Image systemName="chevron.right" font={9.5} foregroundStyle={SystemTint.accent} />
                  </HStack>
                </Button>
              </HStack>
            }
          >
            {previewTraces.length > 0 ? (
              previewTraces.map((trace) => {
                const isFocused = stageTrace?.id === trace.id
                const dotColor = trace.isError
                  ? SystemTint.danger
                  : !trace.done
                    ? SystemTint.info
                    : trace.rerouted
                      ? SystemTint.warn
                      : SystemTint.good
                const detailSource = `trace-preview:${trace.id}`
                const metaParts = [
                  formatClockHHMMSS(trace.time),
                  trace.groupName || trace.agent,
                  trace.tokens > 0 ? `${formatTokensCompact(trace.tokens)} tok` : "",
                  trace.costUsd > 0 ? formatMoney(trace.costUsd, settings.currency, snapshot.fxRate) : "",
                ].filter(Boolean)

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
                          <HStack spacing={5} alignment="center">
                            <Text
                              font={Type.subhead}
                              fontWeight={isFocused ? "bold" : "semibold"}
                              foregroundStyle={isFocused ? SystemTint.accent : "label"}
                              lineLimit={1}
                            >
                              {shortModelName(trace.servedModel)}
                            </Text>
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
                          monospacedDigit={true}
                          foregroundStyle={!trace.done || trace.isError ? dotColor : "secondaryLabel"}
                          lineLimit={1}
                        >
                          {trace.done ? formatLatency(trace.ms) : "流式中"}
                        </Text>
                      </HStack>
                    </Button>

                    <Button
                      buttonStyle="plain"
                      matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: detailSource } : undefined}
                      action={() => {
                        hapticLight()
                        props.onOpenTraceDetail(trace, detailSource)
                      }}
                    >
                      <Image
                        systemName="chevron.right.circle.fill"
                        font={17}
                        foregroundStyle={isFocused ? SystemTint.accent : "tertiaryLabel"}
                      />
                    </Button>
                  </HStack>
                )
              })
            ) : (
              <QuietEmptyState
                systemImage="point.3.connected.trianglepath.dotted"
                title="暂无路由轨迹"
                message="Agent 发起请求后会以 2 秒级频率实时呈现。"
              />
            )}
          </Section>
        </>
      ) : (
        <GatewayControlSections
          snapshot={snapshot}
          settings={settings}
          zoomNamespace={zoomNamespace}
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
      )}
    </>
  )
}
