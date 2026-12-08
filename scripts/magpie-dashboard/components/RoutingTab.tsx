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
import { adaptiveProminentButtonStyle, adaptiveSecondaryButtonStyle, SystemTint, Type } from "../utils/theme"
import { AgentModelPickerSheet } from "./AgentModelPickerSheet"
import { CandidateProviderPoolSection, LiveRouteStage, mergeCandidateLadder } from "./LiveRouteStage"
import { QuietEmptyState, StatTile, StatusDot, StatusPill } from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
import { insetListRowProps } from "./Surface"

type TraceFilter = "all" | "active" | "rerouted" | "errors"

export function RoutingTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  segment: RoutingSegmentId
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  busyAction: string | null
  providerTestStatus: Record<string, { ok: boolean; message: string }>
  onChangeSegment: (segment: RoutingSegmentId) => void
  onOpenGroupDetail: (group: MagpieGroupEntry, source: string) => void
  onOpenTraceDetail: (trace: NormalizedTraceItem, source: string) => void
  onToggleGatewayPause: (pause: boolean) => void
  onLiftCooldown: (item: NormalizedCooldownItem) => void
  onSwitchAgentModel: (agent: NormalizedAgentControl, option: MagpieStateOption) => Promise<boolean>
  onRescanAgents: () => void
  onTestProvider: (providerId: string, model?: string) => void
}) {
  const { snapshot, settings, segment, zoomNamespace } = props
  const [traceFilter, setTraceFilter] = useState<TraceFilter>("all")
  const [focusedTraceId, setFocusedTraceId] = useState<number | null>(null)
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null)
  const discAnim = Motion.disclosure()

  const editingAgent = useMemo(
    () => snapshot.agents.find((a) => a.id === editingAgentId) || null,
    [snapshot.agents, editingAgentId]
  )

  const activeInFlightCount = useMemo(
    () => snapshot.traces.filter((t) => !t.done).length,
    [snapshot.traces]
  )

  const stageTrace = useMemo(() => {
    if (focusedTraceId !== null) {
      const found = snapshot.traces.find((t) => t.id === focusedTraceId)
      if (found) return found
    }
    // Prefer an active in-flight trace if one exists; otherwise the newest trace
    return snapshot.traces.find((t) => !t.done) || snapshot.traces[0] || null
  }, [snapshot.traces, focusedTraceId])

  const isPinnedHistory = Boolean(focusedTraceId !== null && stageTrace && stageTrace.id === focusedTraceId)
  const stageCandidates = useMemo(() => (stageTrace ? mergeCandidateLadder(stageTrace) : []), [stageTrace])

  const filteredTraces = useMemo(() => {
    const list = snapshot.traces.slice(0, 50)
    if (traceFilter === "active") return list.filter((t) => !t.done)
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
          {/* 核心：iOS 原生实时路由拓扑舞台 */}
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
          </Section>

          {/* 合并相同提供商后的候选顺位池（原生 List 虚拟化，120Hz 零卡顿） */}
          {stageTrace ? (
            <CandidateProviderPoolSection snapshot={snapshot} candidates={stageCandidates} />
          ) : null}

          {/* 4-Metric 实时遥测条 + 轨迹筛选 */}
          <Section>
            <HStack spacing={8} {...insetListRowProps()}>
              <StatTile
                label="总请求"
                value={formatCount(snapshot.traceTotals.requests || snapshot.traces.length)}
                color={SystemTint.accent}
              />
              <StatTile
                label="进行中"
                value={formatCount(activeInFlightCount)}
                color={activeInFlightCount > 0 ? SystemTint.info : "secondaryLabel"}
              />
              <StatTile
                label="自动改路"
                value={formatCount(snapshot.traceTotals.rerouted)}
                color={snapshot.traceTotals.rerouted > 0 ? SystemTint.warn : SystemTint.good}
              />
              <StatTile
                label="异常"
                value={formatCount(snapshot.traceTotals.errors)}
                color={snapshot.traceTotals.errors > 0 ? SystemTint.danger : SystemTint.good}
              />
            </HStack>
            <VStack {...insetListRowProps()} padding={{ top: 8 }}>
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
                <Text tag="active">{activeInFlightCount > 0 ? `进行中(${activeInFlightCount})` : "进行中"}</Text>
                <Text tag="rerouted">已改路</Text>
                <Text tag="errors">异常</Text>
              </Picker>
            </VStack>
          </Section>

          {/* 实时请求流：轻点行置顶到上方拓扑舞台回放，点右侧进入二级链路诊断 */}
          <Section
            header={
              <HStack>
                <Text>实时请求流 · 轻点置顶拓扑回放</Text>
                <Spacer />
                <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                  {`${filteredTraces.length} 条`}
                </Text>
              </HStack>
            }
          >
            {filteredTraces.length > 0 ? (
              filteredTraces.map((trace) => {
                const isFocused = stageTrace?.id === trace.id
                const dotColor = trace.isError
                  ? SystemTint.danger
                  : !trace.done
                    ? SystemTint.info
                    : trace.rerouted
                      ? SystemTint.warn
                      : SystemTint.good
                const detailSource = `trace-row:${trace.id}`
                const metaParts = [
                  formatClockHHMMSS(trace.time),
                  trace.groupName ? trace.groupName : trace.agent,
                  trace.tokens > 0 ? `${formatTokensCompact(trace.tokens)} tok` : "",
                  trace.costUsd > 0 ? formatMoney(trace.costUsd, settings.currency, snapshot.fxRate) : "",
                ].filter(Boolean)

                return (
                  <HStack
                    key={trace.id}
                    alignment="center"
                    spacing={8}
                    padding={{ vertical: 3 }}
                    frame={{ maxWidth: "infinity" }}
                  >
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
                        <HStack spacing={3} alignment="center">
                          <ProviderIcon
                            id={trace.agent}
                            icon={trace.agentIcon || snapshot.iconMap[trace.agent]}
                            name={trace.agent}
                            size={24}
                          />
                          <Image systemName="arrow.right" font={8} foregroundStyle="tertiaryLabel" />
                          <ProviderIcon
                            id={trace.order?.[0]?.provider || trace.provider}
                            icon={snapshot.iconMap[trace.order?.[0]?.provider || ""] || trace.providerIcon || snapshot.iconMap[trace.provider]}
                            name={trace.order?.[0]?.name || trace.provider || trace.servedModel}
                            size={24}
                          />
                        </HStack>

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
                            {trace.effort ? (
                              <Text
                                font={9.5}
                                foregroundStyle="secondaryLabel"
                                padding={{ horizontal: 4.5, vertical: 1 }}
                                background={<Capsule fill={SystemTint.badgeBg} />}
                                lineLimit={1}
                              >
                                {trace.effort}
                              </Text>
                            ) : null}
                            {trace.rerouted ? (
                              <Text
                                font={9.5}
                                fontWeight="semibold"
                                foregroundStyle={SystemTint.warn}
                                padding={{ horizontal: 4.5, vertical: 1 }}
                                background={<Capsule fill={SystemTint.warn} opacity={0.14} />}
                                lineLimit={1}
                              >
                                {`×${trace.tries.length}`}
                              </Text>
                            ) : null}
                          </HStack>
                          <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                            {metaParts.join(" · ")}
                          </Text>
                        </VStack>

                        <VStack alignment="trailing" spacing={2}>
                          <Text
                            font={Type.caption}
                            fontWeight={!trace.done || trace.isError ? "semibold" : "medium"}
                            monospacedDigit={true}
                            foregroundStyle={!trace.done || trace.isError ? dotColor : "secondaryLabel"}
                            lineLimit={1}
                          >
                            {trace.done ? formatLatency(trace.ms) : "流式中"}
                          </Text>
                          {isFocused ? (
                            <Text font={9.5} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
                              {isPinnedHistory ? "回放中" : "实时主视图"}
                            </Text>
                          ) : null}
                        </VStack>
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
                title={traceFilter === "all" ? "暂无路由轨迹" : "该筛选下暂无记录"}
                message="Agent 通过 Magpie 发起请求后会以 2 秒级频率实时呈现于此。"
              />
            )}
          </Section>
        </>
      ) : (
        <>
          {/* 网关总控 */}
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

          {/* 供应商测活 */}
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
