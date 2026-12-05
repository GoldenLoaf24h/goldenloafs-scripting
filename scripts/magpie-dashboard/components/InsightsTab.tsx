import {
  Button,
  Capsule,
  Circle,
  HStack,
  Image,
  RoundedRectangle,
  Spacer,
  Text,
  useMemo,
  useState,
  VStack,
} from "scripting"
import type {
  DashboardSnapshot,
  InsightsSegmentId,
  MagpieSettings,
  MagpieStateOption,
  NormalizedAgentControl,
  NormalizedCooldownItem,
} from "../models/types"
import {
  contextHealthSummary,
  formatClockHHMM,
  formatCountdown,
  formatCount,
  formatLatency,
  formatMoney,
  formatTokensCompact,
  friendlyContextShareName,
  friendlyRoutingMode,
  maskIdentity,
  shortModelName,
} from "../utils/format"
import { hapticLight, Motion, runWithSpring } from "../utils/motion"
import {
  contextShareColor,
  getTheme,
  providerSymbol,
  Radius,
  Space,
  Type,
} from "../utils/theme"
import { AgentModelPickerSheet } from "./AgentModelPickerSheet"
import { StatusDot, StatusPill } from "./Badges"
import { FluidBar, SegmentedFluidBar } from "./FluidBar"
import { GlassCard, Hairline } from "./GlassSurface"
import { ProgressRing } from "./ProgressRing"
import { SegmentedControl, SignalChip } from "./SegmentedControl"
import { QuietEmptyState } from "./States"

export function InsightsTab(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  segment: InsightsSegmentId
  busyAction: string | null
  providerTestStatus: Record<string, { ok: boolean; message: string }>
  onChangeSegment: (seg: InsightsSegmentId) => void
  onToggleGatewayPause: (pause: boolean) => void
  onLiftCooldown: (item: NormalizedCooldownItem) => void
  onSwitchAgentModel: (agent: NormalizedAgentControl, option: MagpieStateOption) => Promise<boolean>
  onRescanAgents: () => void
  onTestProvider: (providerId: string, model?: string) => void
}) {
  const { snapshot, settings, segment } = props
  const theme = getTheme(settings.palette)
  const [expandedTraceId, setExpandedTraceId] = useState<number | null>(null)
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null)

  const editingAgent = useMemo(
    () => snapshot.agents.find((a) => a.id === editingAgentId) || null,
    [snapshot.agents, editingAgentId]
  )

  const recentTraces = useMemo(() => snapshot.traces.slice(0, 24), [snapshot.traces])

  const mcpSuccessRate = useMemo(() => {
    if (!snapshot.mcp || snapshot.mcp.calls <= 0) return 1
    return Math.max(0, Math.min(1, (snapshot.mcp.calls - snapshot.mcp.failed) / snapshot.mcp.calls))
  }, [snapshot.mcp])

  return (
    <VStack
      alignment="leading"
      spacing={Space.sectionGap}
      frame={{ maxWidth: "infinity" }}
      sheet={{
        isPresented: Boolean(editingAgent),
        onChanged: (presented: boolean) => {
          if (!presented) setEditingAgentId(null)
        },
        content: editingAgent ? (
          <AgentModelPickerSheet
            agent={editingAgent}
            settings={settings}
            saving={props.busyAction === `agent:${editingAgent.id}`}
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
      {/* 顶部 Liquid Glass 融合三段切换 */}
      <SegmentedControl<InsightsSegmentId>
        fullWidth={true}
        paletteId={settings.palette}
        value={segment}
        onChange={props.onChangeSegment}
        options={[
          { value: "trace", label: "近期轨迹" },
          { value: "control", label: "路由管控" },
          { value: "health", label: "健康体检" },
        ]}
      />

      {/* ===================== 子视图 1：近期轨迹 ===================== */}
      {segment === "trace" ? (
        <VStack alignment="leading" spacing={Space.sectionGap} frame={{ maxWidth: "infinity" }}>
          <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
            <SignalChip
              label="近期请求"
              value={formatCount(snapshot.traceTotals.requests || recentTraces.length)}
              detail="追踪窗口"
              color={theme.accent}
              paletteId={settings.palette}
            />
            <SignalChip
              label="自动救场"
              value={`${snapshot.traceTotals.rerouted || 0}`}
              detail="跨线切流"
              color={snapshot.traceTotals.rerouted > 0 ? theme.amber : theme.sage}
              paletteId={settings.palette}
            />
            <SignalChip
              label="异常"
              value={`${snapshot.traceTotals.errors || 0}`}
              detail="失败请求"
              color={snapshot.traceTotals.errors > 0 ? theme.coral : theme.sage}
              paletteId={settings.palette}
            />
          </HStack>

          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={6}>
            <HStack alignment="center" frame={{ maxWidth: "infinity" }} padding={{ bottom: 6 }}>
              <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                请求时间轴
              </Text>
              <Spacer />
              <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
                轻点可展开路由跳点
              </Text>
            </HStack>

            {recentTraces.length === 0 ? (
              <QuietEmptyState
                systemImage="waveform.path"
                title="暂无近期路由轨迹"
                message="当 Agent 经过 Magpie 发起请求时，这里会按时间轴记录每一跳的路由与耗时。"
                paletteId={settings.palette}
              />
            ) : (
              <VStack alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                {recentTraces.map((tr, idx) => {
                  const expanded = expandedTraceId === tr.id
                  const dotColor = !tr.done
                    ? theme.accent
                    : tr.isError
                    ? theme.coral
                    : tr.rerouted
                    ? theme.amber
                    : theme.sage

                  return (
                    <VStack key={`${tr.id}-${idx}`} alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                      <Button
                        buttonStyle="plain"
                        action={() => {
                          hapticLight()
                          runWithSpring(
                            () => setExpandedTraceId(expanded ? null : tr.id),
                            Motion.surfaceSpring()
                          )
                        }}
                      >
                        <VStack alignment="leading" spacing={6} padding={{ vertical: 11 }} frame={{ maxWidth: "infinity" }}>
                          <HStack alignment="center" spacing={9} frame={{ maxWidth: "infinity" }}>
                            <StatusDot color={dotColor} size={7} breathing={!tr.done} />
                            <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity" }}>
                              <HStack spacing={6} alignment="center">
                                <Text
                                  font={Type.title}
                                  fontWeight="semibold"
                                  foregroundStyle={theme.inkPrimary}
                                  lineLimit={1}
                                >
                                  {shortModelName(tr.servedModel)}
                                </Text>
                                {tr.rerouted ? (
                                  <Text
                                    font={Type.micro}
                                    fontWeight="semibold"
                                    foregroundStyle={theme.amber}
                                    padding={{ horizontal: 6, vertical: 2 }}
                                    background={<Capsule fill={theme.amberSoft} />}
                                    lineLimit={1}
                                    fixedSize={{ horizontal: true, vertical: false }}
                                  >
                                    已救场
                                  </Text>
                                ) : null}
                              </HStack>
                              <Text
                                font={Type.caption}
                                foregroundStyle={theme.inkMuted}
                                monospacedDigit={true}
                                lineLimit={1}
                              >
                                {[
                                  tr.agent,
                                  tr.groupName ? `路由 · ${tr.groupName}` : tr.provider,
                                  formatClockHHMM(tr.time),
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </Text>
                            </VStack>
                            <Spacer />
                            <VStack
                              alignment="trailing"
                              spacing={2}
                              fixedSize={{ horizontal: true, vertical: false }}
                              layoutPriority={1}
                            >
                              <Text
                                font={Type.subhead}
                                fontWeight="semibold"
                                foregroundStyle={tr.isError ? theme.coral : theme.inkPrimary}
                                monospacedDigit={true}
                                lineLimit={1}
                              >
                                {!tr.done ? "进行中" : formatLatency(tr.ms)}
                              </Text>
                              <Text
                                font={Type.caption}
                                foregroundStyle={theme.inkMuted}
                                monospacedDigit={true}
                                lineLimit={1}
                              >
                                {tr.costUsd > 0
                                  ? formatMoney(tr.costUsd, settings.currency, snapshot.fxRate)
                                  : tr.tokens > 0
                                  ? `${formatTokensCompact(tr.tokens)} tok`
                                  : `HTTP ${tr.status || "—"}`}
                              </Text>
                            </VStack>
                          </HStack>

                          {/* 展开的跳点链路 */}
                          {expanded ? (
                            <VStack
                              alignment="leading"
                              spacing={6}
                              padding={11}
                              background={
                                <RoundedRectangle
                                  cornerRadius={Radius.inner}
                                  style="continuous"
                                  fill={theme.surfaceElevated}
                                />
                              }
                              frame={{ maxWidth: "infinity" }}
                            >
                              <Text font={Type.caption} fontWeight="semibold" foregroundStyle={theme.inkSecondary}>
                                {`请求目标：${shortModelName(tr.requestedModel)} · 候选 ${tr.orderCount || tr.tries.length || 1} 路`}
                              </Text>
                              {tr.tries.length > 0 ? (
                                tr.tries.map((tItem, tIdx) => {
                                  const ok = !tItem.status || (tItem.status >= 200 && tItem.status < 300)
                                  return (
                                    <HStack key={`try-${tIdx}`} alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
                                      <Circle
                                        fill={ok ? theme.sage : theme.coral}
                                        frame={{ width: 6, height: 6 }}
                                      />
                                      <Text
                                        font={Type.caption}
                                        foregroundStyle={theme.inkPrimary}
                                        lineLimit={1}
                                      >
                                        {`${tIdx + 1}. ${shortModelName(tItem.served || tItem.model || tItem.id)}`}
                                      </Text>
                                      <Spacer />
                                      <Text
                                        font={Type.caption}
                                        foregroundStyle={ok ? theme.inkMuted : theme.coral}
                                        monospacedDigit={true}
                                        lineLimit={1}
                                        fixedSize={{ horizontal: true, vertical: false }}
                                        layoutPriority={1}
                                      >
                                        {`${tItem.status || "…"} · ${formatLatency(tItem.ms || 0)}`}
                                      </Text>
                                    </HStack>
                                  )
                                })
                              ) : (
                                <Text
                                  font={Type.caption}
                                  foregroundStyle={theme.inkMuted}
                                  monospacedDigit={true}
                                  lineSpacing={2}
                                >
                                  {`直连完成 · 总计 ${formatTokensCompact(tr.tokens)} tokens（输出 ${formatTokensCompact(tr.outTokens)}）`}
                                </Text>
                              )}
                            </VStack>
                          ) : null}
                        </VStack>
                      </Button>
                      {idx < recentTraces.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                    </VStack>
                  )
                })}
              </VStack>
            )}
          </GlassCard>
        </VStack>
      ) : null}

      {/* ===================== 子视图 2：路由与远程管控 ===================== */}
      {segment === "control" ? (
        <VStack alignment="leading" spacing={Space.sectionGap} frame={{ maxWidth: "infinity" }}>
          {/* 网关总控 */}
          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
            <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
              <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity" }}>
                <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                  远程网关总控
                </Text>
                <Text font={Type.caption} foregroundStyle={theme.inkMuted} lineSpacing={2}>
                  {snapshot.gatewayPaused
                    ? "当前已暂停转发，Agent 请求将回退自身默认设置"
                    : "所有已接入 Agent 正在通过 Magpie 统一调度"}
                </Text>
              </VStack>
              <StatusPill
                label={snapshot.gatewayPaused ? "已暂停" : "运行中"}
                color={snapshot.gatewayPaused ? theme.amber : theme.sage}
                background={snapshot.gatewayPaused ? theme.amberSoft : theme.sageSoft}
              />
            </HStack>

            <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
              <Button
                buttonStyle="plain"
                disabled={props.busyAction === "gateway-pause"}
                frame={{ maxWidth: "infinity" }}
                action={() => {
                  hapticLight()
                  props.onToggleGatewayPause(!snapshot.gatewayPaused)
                }}
              >
                <HStack
                  alignment="center"
                  spacing={6}
                  padding={{ vertical: 10 }}
                  frame={{ maxWidth: "infinity" }}
                  background={
                    <RoundedRectangle
                      cornerRadius={Radius.control}
                      style="continuous"
                      fill={snapshot.gatewayPaused ? theme.sageSoft : theme.amberSoft}
                    />
                  }
                >
                  <Image
                    systemName={snapshot.gatewayPaused ? "play.fill" : "pause.fill"}
                    font={13}
                    foregroundStyle={snapshot.gatewayPaused ? theme.sage : theme.amber}
                  />
                  <Text
                    font={Type.subhead}
                    fontWeight="semibold"
                    foregroundStyle={snapshot.gatewayPaused ? theme.sage : theme.amber}
                    lineLimit={1}
                    minScaleFactor={0.84}
                    allowsTightening={true}
                  >
                    {snapshot.gatewayPaused ? "恢复网关转发" : "暂停网关转发"}
                  </Text>
                </HStack>
              </Button>

              <Button
                buttonStyle="plain"
                disabled={props.busyAction === "rescan-agents"}
                frame={{ maxWidth: "infinity" }}
                action={() => {
                  hapticLight()
                  props.onRescanAgents()
                }}
              >
                <HStack
                  alignment="center"
                  spacing={6}
                  padding={{ vertical: 10 }}
                  frame={{ maxWidth: "infinity" }}
                  background={
                    <RoundedRectangle
                      cornerRadius={Radius.control}
                      style="continuous"
                      fill={theme.surfaceElevated}
                    />
                  }
                >
                  <Image systemName="arrow.triangle.2.circlepath" font={13} foregroundStyle={theme.accent} />
                  <Text
                    font={Type.subhead}
                    fontWeight="semibold"
                    foregroundStyle={theme.inkPrimary}
                    lineLimit={1}
                    minScaleFactor={0.84}
                    allowsTightening={true}
                  >
                    {props.busyAction === "rescan-agents" ? "扫描中..." : "重扫 Agent"}
                  </Text>
                </HStack>
              </Button>
            </HStack>
          </GlassCard>

          {/* 冷却救急 */}
          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={10}>
            <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
              <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                冷却通道管理
              </Text>
              <Spacer />
              <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true}>
                {snapshot.cooldowns.length > 0 ? `${snapshot.cooldowns.length} 个冷却中` : "全部畅通"}
              </Text>
            </HStack>

            {snapshot.cooldowns.length === 0 ? (
              <HStack spacing={8} alignment="center" padding={{ vertical: 4 }}>
                <Image systemName="checkmark.circle.fill" font={16} foregroundStyle={theme.sage} />
                <Text font={Type.subhead} foregroundStyle={theme.inkSecondary}>
                  当前没有处于限流冷却的账号或密钥。
                </Text>
              </HStack>
            ) : (
              <VStack alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                {snapshot.cooldowns.map((cd, idx) => (
                  <VStack key={`${cd.key}-${idx}`} alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                    <HStack alignment="center" spacing={10} padding={{ vertical: 10 }} frame={{ maxWidth: "infinity" }}>
                      <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity" }}>
                        <Text font={Type.title} fontWeight="semibold" foregroundStyle={theme.inkPrimary} lineLimit={1}>
                          {`${cd.providerName} · ${maskIdentity(cd.subject, settings.privacyMask)}`}
                        </Text>
                        <Text
                          font={Type.caption}
                          foregroundStyle={theme.inkMuted}
                          monospacedDigit={true}
                          lineLimit={1}
                        >
                          {[cd.model ? shortModelName(cd.model) : "", cd.reason, cd.until ? formatCountdown(undefined, cd.until) : ""]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </VStack>
                      <Button
                        buttonStyle="plain"
                        disabled={props.busyAction === `unrest:${cd.key}`}
                        layoutPriority={1}
                        action={() => {
                          hapticLight()
                          props.onLiftCooldown(cd)
                        }}
                      >
                        <Text
                          font={Type.caption}
                          fontWeight="semibold"
                          foregroundStyle={theme.amber}
                          padding={{ horizontal: 11, vertical: 6 }}
                          background={<Capsule fill={theme.amberSoft} />}
                          lineLimit={1}
                          fixedSize={{ horizontal: true, vertical: false }}
                        >
                          {props.busyAction === `unrest:${cd.key}` ? "放行中" : "解除冷却"}
                        </Text>
                      </Button>
                    </HStack>
                    {idx < snapshot.cooldowns.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                  </VStack>
                ))}
              </VStack>
            )}
          </GlassCard>

          {/* Agent 模型远程切换 */}
          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={6}>
            <HStack alignment="center" frame={{ maxWidth: "infinity" }} padding={{ bottom: 6 }}>
              <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                Agent 模型切换
              </Text>
              <Spacer />
              <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
                轻点远程修改
              </Text>
            </HStack>

            {snapshot.agents.length === 0 ? (
              <QuietEmptyState
                systemImage="cpu"
                title="未检测到已配置的 Agent"
                message="在电脑端使用 Magpie 接入 Claude Code / Codex 后，这里可直接远程切换模型。"
                paletteId={settings.palette}
              />
            ) : (
              <VStack alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                {snapshot.agents.map((ag, idx) => (
                  <VStack key={ag.id} alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                    <Button
                      buttonStyle="plain"
                      disabled={ag.availableOptions.length === 0}
                      action={() => {
                        hapticLight()
                        setEditingAgentId(ag.id)
                      }}
                    >
                      <HStack alignment="center" spacing={10} padding={{ vertical: 11 }} frame={{ maxWidth: "infinity" }}>
                        <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity" }}>
                          <HStack spacing={6} alignment="center">
                            <Text font={Type.title} fontWeight="semibold" foregroundStyle={theme.inkPrimary} lineLimit={1}>
                              {ag.name}
                            </Text>
                            <Circle
                              fill={ag.wired ? theme.sage : theme.inkMuted}
                              frame={{ width: 6, height: 6 }}
                            />
                          </HStack>
                          <Text font={Type.caption} foregroundStyle={theme.inkSecondary} lineLimit={1}>
                            {shortModelName(ag.currentModelLabel || ag.currentModelValue)}
                          </Text>
                        </VStack>
                        <Spacer />
                        {ag.availableOptions.length > 0 ? (
                          <HStack
                            spacing={4}
                            alignment="center"
                            padding={{ horizontal: 10, vertical: 5 }}
                            background={<Capsule fill={theme.accentSoft} />}
                            fixedSize={{ horizontal: true, vertical: false }}
                            layoutPriority={1}
                          >
                            <Text font={Type.caption} fontWeight="semibold" foregroundStyle={theme.accent} lineLimit={1}>
                              切换
                            </Text>
                            <Image systemName="chevron.right" font={9} foregroundStyle={theme.accent} />
                          </HStack>
                        ) : (
                          <Text
                            font={Type.caption}
                            foregroundStyle={theme.inkMuted}
                            lineLimit={1}
                            fixedSize={{ horizontal: true, vertical: false }}
                          >
                            只读
                          </Text>
                        )}
                      </HStack>
                    </Button>
                    {idx < snapshot.agents.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                  </VStack>
                ))}
              </VStack>
            )}
          </GlassCard>

          {/* 路由组一览 */}
          {snapshot.groups.length > 0 ? (
            <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={6}>
              <HStack alignment="center" frame={{ maxWidth: "infinity" }} padding={{ bottom: 6 }}>
                <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                  智能路由组
                </Text>
                <Spacer />
              <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true}>
                  {`${snapshot.groups.length} 组`}
                </Text>
              </HStack>

              <VStack alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                {snapshot.groups.map((grp, idx) => {
                  const total = grp.memberInfo?.length || grp.members?.length || 0
                  const readyCount = grp.memberInfo
                    ? grp.memberInfo.filter((m) => m.ready !== false).length
                    : total
                  return (
                    <VStack key={grp.id} alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                      <HStack alignment="center" spacing={10} padding={{ vertical: 10 }} frame={{ maxWidth: "infinity" }}>
                        <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity" }}>
                          <HStack spacing={6} alignment="center">
                            <Text font={Type.title} fontWeight="semibold" foregroundStyle={theme.inkPrimary} lineLimit={1}>
                              {grp.name}
                            </Text>
                            <Text
                              font={Type.micro}
                              fontWeight="medium"
                              foregroundStyle={theme.inkSecondary}
                              padding={{ horizontal: 7, vertical: 2 }}
                              background={<Capsule fill={theme.track} />}
                              lineLimit={1}
                              fixedSize={{ horizontal: true, vertical: false }}
                            >
                              {friendlyRoutingMode(grp.routing)}
                            </Text>
                          </HStack>
                          <Text
                            font={Type.caption}
                            foregroundStyle={theme.inkMuted}
                            monospacedDigit={true}
                            lineLimit={1}
                          >
                            {`就绪 ${readyCount}/${total} 路${grp.rules && grp.rules.length > 0 ? ` · ${grp.rules.length} 条分流规则` : ""}`}
                          </Text>
                        </VStack>
                        <StatusDot
                          color={grp.ready === false ? theme.amber : theme.sage}
                          size={7}
                        />
                      </HStack>
                      {idx < snapshot.groups.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                    </VStack>
                  )
                })}
              </VStack>
            </GlassCard>
          ) : null}

          {/* 供应商一键测活 */}
          {snapshot.providers.length > 0 ? (
            <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={6}>
              <HStack alignment="center" frame={{ maxWidth: "infinity" }} padding={{ bottom: 6 }}>
                <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                  供应商测活
                </Text>
                <Spacer />
              <Text font={Type.caption} foregroundStyle={theme.inkMuted} monospacedDigit={true}>
                  {`${snapshot.providers.length} 家`}
                </Text>
              </HStack>

              <VStack alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                {snapshot.providers.slice(0, 10).map((prov, idx, arr) => {
                  const testRes = props.providerTestStatus[prov.id]
                  const testing = props.busyAction === `test:${prov.id}`
                  return (
                    <VStack key={prov.id} alignment="leading" spacing={0} frame={{ maxWidth: "infinity" }}>
                      <HStack alignment="center" spacing={10} padding={{ vertical: 10 }} frame={{ maxWidth: "infinity" }}>
                        <Image
                          systemName={providerSymbol(prov.id)}
                          font={14}
                          foregroundStyle={prov.off ? theme.inkMuted : theme.accent}
                        />
                        <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity" }}>
                          <Text font={Type.title} fontWeight="medium" foregroundStyle={theme.inkPrimary} lineLimit={1}>
                            {prov.name || prov.id}
                          </Text>
                          <Text
                            font={Type.caption}
                            foregroundStyle={
                              testRes ? (testRes.ok ? theme.sage : theme.coral) : theme.inkMuted
                            }
                            lineLimit={1}
                          >
                            {testRes
                              ? testRes.message
                              : prov.off
                              ? "已停用"
                              : prov.ready === false
                              ? "待配置"
                              : "就绪"}
                          </Text>
                        </VStack>
                        <Button
                          buttonStyle="plain"
                          disabled={testing || prov.off}
                          layoutPriority={1}
                          action={() => {
                            hapticLight()
                            props.onTestProvider(prov.id, prov.models?.[0])
                          }}
                        >
                          <Text
                            font={Type.caption}
                            fontWeight="semibold"
                            foregroundStyle={testing ? theme.inkMuted : theme.accent}
                            padding={{ horizontal: 10, vertical: 5 }}
                            background={<Capsule fill={theme.track} />}
                            lineLimit={1}
                            fixedSize={{ horizontal: true, vertical: false }}
                          >
                            {testing ? "测试中" : "测活"}
                          </Text>
                        </Button>
                      </HStack>
                      {idx < arr.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                    </VStack>
                  )
                })}
              </VStack>
            </GlassCard>
          ) : null}
        </VStack>
      ) : null}

      {/* ===================== 子视图 3：健康体检 ===================== */}
      {segment === "health" ? (
        <VStack alignment="leading" spacing={Space.sectionGap} frame={{ maxWidth: "infinity" }}>
          {/* 上下文健康度 */}
          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
            <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
              <VStack alignment="leading" spacing={2}>
                <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                  上下文轻盈度体检
                </Text>
                <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
                  评估各 Agent 的缓存命中与上下文构成比例
                </Text>
              </VStack>
              <Spacer />
            </HStack>

            {snapshot.contextAgents.length === 0 ? (
              <QuietEmptyState
                systemImage="heart.text.square"
                title="暂无上下文体检报告"
                message="完成若干轮对话后，Magpie 会自动分析各 Agent 的上下文膨胀与缓存效率。"
                paletteId={settings.palette}
              />
            ) : (
              <VStack alignment="leading" spacing={14} frame={{ maxWidth: "infinity" }}>
                {snapshot.contextAgents.slice(0, 6).map((ca, idx, arr) => {
                  const score = Math.round(Number(ca.score ?? 80))
                  const verdict = contextHealthSummary(score)
                  const scoreColor =
                    verdict.tone === "sage"
                      ? theme.sage
                      : verdict.tone === "amber"
                      ? theme.amber
                      : verdict.tone === "coral"
                      ? theme.coral
                      : theme.accent
                  const shareEntries = Object.entries(ca.shares || {})
                    .filter(([, val]) => typeof val === "number" && val > 0.02)
                    .sort((a, b) => b[1] - a[1])

                  return (
                    <VStack key={`${ca.agent}-${idx}`} alignment="leading" spacing={10} frame={{ maxWidth: "infinity" }}>
                      <HStack alignment="center" spacing={12} frame={{ maxWidth: "infinity" }}>
                        <ProgressRing
                          fraction={score / 100}
                          size={50}
                          lineWidth={5}
                          color={scoreColor}
                          trackColor={theme.track}
                        >
                          <Text
                            font={14}
                            fontWeight="bold"
                            fontDesign="rounded"
                            foregroundStyle={theme.inkPrimary}
                            monospacedDigit={true}
                          >
                            {`${score}`}
                          </Text>
                        </ProgressRing>

                        <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity" }}>
                          <HStack spacing={6} alignment="center">
                            <Text
                              font={Type.title}
                              fontWeight="semibold"
                              foregroundStyle={theme.inkPrimary}
                              lineLimit={1}
                            >
                              {ca.agent}
                            </Text>
                            <Text
                              font={Type.micro}
                              fontWeight="semibold"
                              foregroundStyle={scoreColor}
                              padding={{ horizontal: 7, vertical: 2 }}
                              background={
                                <Capsule
                                  fill={
                                    verdict.tone === "sage"
                                      ? theme.sageSoft
                                      : verdict.tone === "amber"
                                      ? theme.amberSoft
                                      : verdict.tone === "coral"
                                      ? theme.coralSoft
                                      : theme.accentSoft
                                  }
                                />
                              }
                              lineLimit={1}
                              fixedSize={{ horizontal: true, vertical: false }}
                            >
                              {verdict.label}
                            </Text>
                          </HStack>
                          <Text
                            font={Type.caption}
                            foregroundStyle={theme.inkMuted}
                            monospacedDigit={true}
                            minScaleFactor={0.86}
                            allowsTightening={true}
                            lineLimit={1}
                          >
                            {`中位 ${formatTokensCompact(ca.median || 0)} · 缓存 ${Math.round((ca.cache || 0) * 100)}% · 压缩 ${ca.compacts || 0} 次`}
                          </Text>
                        </VStack>
                      </HStack>

                      {shareEntries.length > 0 ? (
                        <VStack alignment="leading" spacing={7} frame={{ maxWidth: "infinity" }}>
                          <SegmentedFluidBar
                            trackColor={theme.track}
                            height={7}
                            segments={shareEntries.map(([k, v]) => ({
                              fraction: v,
                              color: contextShareColor(k, theme),
                            }))}
                          />
                          <VStack alignment="leading" spacing={5} frame={{ maxWidth: "infinity" }}>
                            {[0, 2].map((startIdx) => {
                              const pair = shareEntries.slice(startIdx, startIdx + 2)
                              if (pair.length === 0) return null
                              return (
                                <HStack
                                  key={`share-row-${startIdx}`}
                                  alignment="center"
                                  spacing={12}
                                  frame={{ maxWidth: "infinity" }}
                                >
                                  {pair.map(([k, v]) => (
                                    <HStack
                                      key={k}
                                      spacing={5}
                                      alignment="center"
                                      frame={{ maxWidth: "infinity", alignment: "leading" }}
                                    >
                                      <Circle fill={contextShareColor(k, theme)} frame={{ width: 6, height: 6 }} />
                                      <Text
                                        font={Type.micro}
                                        foregroundStyle={theme.inkMuted}
                                        lineLimit={1}
                                      >
                                        {friendlyContextShareName(k)}
                                      </Text>
                                      <Spacer />
                                      <Text
                                        font={Type.micro}
                                        fontWeight="medium"
                                        foregroundStyle={theme.inkSecondary}
                                        monospacedDigit={true}
                                        lineLimit={1}
                                        fixedSize={{ horizontal: true, vertical: false }}
                                      >
                                        {`${Math.round(v * 100)}%`}
                                      </Text>
                                    </HStack>
                                  ))}
                                  {pair.length === 1 ? <VStack frame={{ maxWidth: "infinity" }} /> : null}
                                </HStack>
                              )
                            })}
                          </VStack>
                        </VStack>
                      ) : null}

                      {idx < arr.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                    </VStack>
                  )
                })}
              </VStack>
            )}
          </GlassCard>

          {/* MCP 工具调用健康 */}
          <GlassCard paletteId={settings.palette} padding={Space.cardPad} spacing={12}>
            <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
              <VStack alignment="leading" spacing={2}>
                <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
                  MCP 工具监控
                </Text>
                <Text font={Type.caption} foregroundStyle={theme.inkMuted}>
                  工具服务成功率与响应速度
                </Text>
              </VStack>
              <Spacer />
              {snapshot.mcp ? (
                <StatusPill
                  label={`成功率 ${Math.round(mcpSuccessRate * 100)}%`}
                  color={mcpSuccessRate >= 0.95 ? theme.sage : theme.amber}
                  background={mcpSuccessRate >= 0.95 ? theme.sageSoft : theme.amberSoft}
                />
              ) : null}
            </HStack>

            {!snapshot.mcp || snapshot.mcp.calls === 0 ? (
              <QuietEmptyState
                systemImage="wrench.and.screwdriver"
                title="暂无 MCP 工具调用记录"
                message="当 Agent 通过 Magpie 调用 MCP 工具时，这里会展示延迟与故障排查信息。"
                paletteId={settings.palette}
              />
            ) : (
              <VStack alignment="leading" spacing={12} frame={{ maxWidth: "infinity" }}>
                <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
                  <SignalChip
                    label="工具调用"
                    value={formatCount(snapshot.mcp.calls)}
                    detail={`失败 ${snapshot.mcp.failed}`}
                    color={theme.accent}
                    paletteId={settings.palette}
                  />
                  <SignalChip
                    label="P50 响应"
                    value={formatLatency(snapshot.mcp.p50 || 0)}
                    detail={`P95 ${formatLatency(snapshot.mcp.p95 || 0)}`}
                    color={theme.sage}
                    paletteId={settings.palette}
                  />
                </HStack>

                {(snapshot.mcp.servers || []).slice(0, 6).map((srv, idx, arr) => {
                  const okRate =
                    srv.calls > 0 ? Math.max(0, (srv.calls - srv.failed) / srv.calls) : 1
                  return (
                    <VStack key={srv.name} alignment="leading" spacing={6} frame={{ maxWidth: "infinity" }}>
                      <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                        <Text font={Type.subhead} fontWeight="semibold" foregroundStyle={theme.inkPrimary} lineLimit={1}>
                          {srv.name}
                        </Text>
                        <Spacer />
                        <Text
                          font={Type.caption}
                          foregroundStyle={theme.inkMuted}
                          monospacedDigit={true}
                          lineLimit={1}
                          fixedSize={{ horizontal: true, vertical: false }}
                          layoutPriority={1}
                        >
                          {`${formatCount(srv.calls)} 次 · ${formatLatency(srv.p50 || 0)}`}
                        </Text>
                      </HStack>
                      <FluidBar
                        fraction={okRate}
                        color={okRate >= 0.95 ? theme.sage : okRate >= 0.8 ? theme.amber : theme.coral}
                        trackColor={theme.track}
                        height={5.5}
                      />
                      {idx < arr.length - 1 ? <Hairline paletteId={settings.palette} /> : null}
                    </VStack>
                  )
                })}
              </VStack>
            )}
          </GlassCard>
        </VStack>
      ) : null}
    </VStack>
  )
}
