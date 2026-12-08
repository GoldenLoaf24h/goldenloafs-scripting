import {
  Button,
  Capsule,
  Circle,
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
import type {
  DashboardSnapshot,
  MagpieGroupEntry,
  MagpieSettings,
  MagpieStateOption,
  NormalizedAgentControl,
  NormalizedCooldownItem,
  NormalizedTraceItem,
  RoutingSegmentId,
} from "../models/types"
import { providerFirstModel } from "../services/magpie_client"
import {
  formatClockHHMM,
  formatCount,
  formatCountdown,
  formatLatency,
  formatMoney,
  friendlyRoutingMode,
  maskIdentity,
  shortModelName,
} from "../utils/format"
import { hapticLight, hapticSelection, Motion, runWithSpring } from "../utils/motion"
import { adaptiveProminentButtonStyle, adaptiveSecondaryButtonStyle, SystemTint, Type } from "../utils/theme"
import { AgentModelPickerSheet } from "./AgentModelPickerSheet"
import { QuietEmptyState, StatTile, StatusDot, StatusPill } from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
import { insetListRowProps } from "./Surface"

type TraceFilter = "all" | "rerouted" | "errors"

export function RoutingTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  segment: RoutingSegmentId
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  busyAction: string | null
  providerTestStatus: Record<string, { ok: boolean; message: string }>
  onChangeSegment: (segment: RoutingSegmentId) => void
  onOpenGroupDetail: (group: MagpieGroupEntry, source: string) => void
  onToggleGatewayPause: (pause: boolean) => void
  onLiftCooldown: (item: NormalizedCooldownItem) => void
  onSwitchAgentModel: (agent: NormalizedAgentControl, option: MagpieStateOption) => Promise<boolean>
  onRescanAgents: () => void
  onTestProvider: (providerId: string, model?: string) => void
}) {
  const { snapshot, settings, segment, zoomNamespace } = props
  const [traceFilter, setTraceFilter] = useState<TraceFilter>("all")
  const [expandedTraceId, setExpandedTraceId] = useState<number | null>(null)
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null)
  const discAnim = Motion.disclosure()

  const editingAgent = useMemo(
    () => snapshot.agents.find((a) => a.id === editingAgentId) || null,
    [snapshot.agents, editingAgentId]
  )

  const filteredTraces = useMemo(() => {
    const list = snapshot.traces.slice(0, 40)
    if (traceFilter === "rerouted") return list.filter((t) => t.rerouted)
    if (traceFilter === "errors") return list.filter((t) => t.isError)
    return list
  }, [snapshot.traces, traceFilter])

  return (
    <>
      <Section>
        <VStack
          {...insetListRowProps()}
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
          <Section>
            <HStack spacing={8} {...insetListRowProps()}>
              <StatTile
                label="近期请求"
                value={formatCount(snapshot.traceTotals.requests || snapshot.traces.length)}
                color={SystemTint.accent}
              />
              <StatTile
                label="自动改路"
                value={formatCount(snapshot.traceTotals.rerouted)}
                color={snapshot.traceTotals.rerouted > 0 ? SystemTint.warn : SystemTint.good}
              />
              <StatTile
                label="异常失败"
                value={formatCount(snapshot.traceTotals.errors)}
                color={snapshot.traceTotals.errors > 0 ? SystemTint.danger : SystemTint.good}
              />
            </HStack>
            <VStack {...insetListRowProps()} padding={{ top: 6 }}>
              <Picker
                title="轨迹筛选"
                pickerStyle="segmented"
                value={traceFilter}
                onChanged={(next: string) => {
                  hapticSelection()
                  runWithSpring(() => setTraceFilter(next as TraceFilter), discAnim)
                }}
              >
                <Text tag="all">全部</Text>
                <Text tag="rerouted">已改路</Text>
                <Text tag="errors">异常</Text>
              </Picker>
            </VStack>
          </Section>

          <Section header={<Text>请求流 · 轻点展开上游尝试链</Text>}>
            {filteredTraces.length > 0 ? (
              filteredTraces.map((trace) => {
                const open = expandedTraceId === trace.id
                const dotColor = trace.isError
                  ? SystemTint.danger
                  : !trace.done
                    ? SystemTint.accent
                    : trace.rerouted
                      ? SystemTint.warn
                      : SystemTint.good
                return (
                  <VStack
                    key={trace.id}
                    alignment="leading"
                    spacing={0}
                    animation={discAnim ? { animation: discAnim, value: open } : undefined}
                  >
                    <Button
                      buttonStyle="plain"
                      action={() => {
                        hapticSelection()
                        runWithSpring(
                          () => setExpandedTraceId((cur) => (cur === trace.id ? null : trace.id)),
                          discAnim
                        )
                      }}
                    >
                      <HStack spacing={9} padding={{ vertical: 4 }} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                        <StatusDot color={dotColor} size={6} />
                        <ProviderIcon
                          id={trace.agent}
                          icon={trace.agentIcon || snapshot.iconMap[trace.agent]}
                          name={trace.agent}
                          size={28}
                        />
                        <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                          <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                            {shortModelName(trace.servedModel)}
                          </Text>
                          <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={1}>
                            {`${trace.agent} · ${formatClockHHMM(trace.time)}${trace.rerouted ? " · 已改路" : ""}${trace.costUsd > 0 ? ` · ${formatMoney(trace.costUsd, settings.currency, snapshot.fxRate)}` : ""}`}
                          </Text>
                        </VStack>
                        <Text
                          font={Type.caption}
                          monospacedDigit={true}
                          foregroundStyle={trace.isError ? dotColor : "secondaryLabel"}
                          lineLimit={1}
                        >
                          {trace.done ? formatLatency(trace.ms) : "进行中"}
                        </Text>
                        <Image
                          systemName="chevron.down"
                          font={11}
                          foregroundStyle="secondaryLabel"
                          rotationEffect={open ? -180 : 0}
                        />
                      </HStack>
                    </Button>
                    {open ? <TraceDetailBlock trace={trace} /> : null}
                  </VStack>
                )
              })
            ) : (
              <QuietEmptyState
                systemImage="point.3.connected.trianglepath.dotted"
                title={traceFilter === "all" ? "暂无路由轨迹" : "该筛选下暂无记录"}
                message="Agent 通过 Magpie 发起请求后会实时展示在此。"
              />
            )}
          </Section>
        </>
      ) : (
        <>
          <Section header={<Text>远程网关总控</Text>}>
            <HStack alignment="center" spacing={10}>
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

          {snapshot.providers.length > 0 ? (
            <Section header={<Text>{`供应商一键测活 (${snapshot.providers.length})`}</Text>}>
              {snapshot.providers.slice(0, 12).map((prov) => {
                const res = props.providerTestStatus[prov.id]
                const testing = props.busyAction === `test:${prov.id}`
                return (
                  <HStack key={prov.id} alignment="center" spacing={10}>
                    <ProviderIcon id={prov.id} icon={prov.icon} name={prov.name} size={28} />
                    <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                      <Text font={Type.subhead} fontWeight="medium" lineLimit={1}>
                        {prov.name || prov.id}
                      </Text>
                      <Text
                        font={Type.caption}
                        foregroundStyle={res ? (res.ok ? SystemTint.good : SystemTint.danger) : "secondaryLabel"}
                        lineLimit={1}
                      >
                        {res ? res.message : prov.off ? "已停用" : prov.ready === false ? "待配置" : "就绪"}
                      </Text>
                    </VStack>
                    <Button
                      buttonStyle="bordered"
                      tint={SystemTint.accent}
                      disabled={Boolean(props.busyAction) || snapshot.isDemo || prov.off === true}
                      action={() => {
                        hapticLight()
                        props.onTestProvider(prov.id, providerFirstModel(prov))
                      }}
                    >
                      <Text font={Type.caption} fontWeight="semibold">
                        {testing ? "测试中" : "测活"}
                      </Text>
                    </Button>
                  </HStack>
                )
              })}
            </Section>
          ) : null}
        </>
      )}
    </>
  )
}

function TraceDetailBlock({ trace }: { trace: NormalizedTraceItem }) {
  const attempts = trace.tries.slice(0, 10)
  return (
    <VStack
      alignment="leading"
      spacing={6}
      padding={{ top: 6, bottom: 6, leading: 38, trailing: 4 }}
      frame={{ maxWidth: "infinity", alignment: "leading" }}
      transition={Motion.disclosureTransition()}
    >
      <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={2}>
        {`目标：${shortModelName(trace.requestedModel)}${trace.groupName ? ` · 路由组 ${trace.groupName}` : ""}`}
      </Text>
      {attempts.map((attempt, idx) => {
        const failed = Boolean(attempt.error) || (attempt.status ?? 0) >= 400
        return (
          <HStack key={idx} spacing={6} frame={{ maxWidth: "infinity" }}>
            <Text font={Type.caption} foregroundStyle={failed ? SystemTint.danger : "label"} lineLimit={1}>
              {`${idx + 1}. ${shortModelName(attempt.served || attempt.model || attempt.id)}`}
            </Text>
            <Spacer />
            <Text font="caption2" foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
              {`${attempt.status || "—"} · ${formatLatency(attempt.ms ?? 0)}`}
            </Text>
          </HStack>
        )
      })}
      {attempts.length === 0 ? (
        <Text font={Type.caption} foregroundStyle="secondaryLabel">
          {trace.done ? (trace.status ? `HTTP ${trace.status}` : "暂无上游响应状态") : "等待上游响应..."}
        </Text>
      ) : null}
    </VStack>
  )
}
