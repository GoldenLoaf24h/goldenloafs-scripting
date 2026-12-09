import {
  Button,
  Capsule,
  Circle,
  HStack,
  Image,
  RoundedRectangle,
  Section,
  Spacer,
  Text,
  VStack,
  ZStack,
  useEffect,
  useMemo,
  useState,
  type Color,
  type CommonViewProps,
} from "scripting"
import type {
  DashboardSnapshot,
  MagpieSettings,
  MagpieTraceOrderItem,
  MagpieTraceTry,
  NormalizedTraceItem,
} from "../models/types"
import {
  formatClockHHMMSS,
  formatLatency,
  formatMoney,
  formatTokensCompact,
  friendlyRoutingMode,
  shortModelName,
} from "../utils/format"
import { hapticLight, hapticSelection, Motion, runWithSpring } from "../utils/motion"
import { computeProviderAffinity } from "../utils/scoring"
import { heroAccentGradient, Radius, remainingQuotaColor, SystemTint, Type } from "../utils/theme"
import { QuotaProgressBar } from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
import { Hairline, HeroGlassCard, insetListRowProps, SurfaceCard } from "./Surface"

type CandidateStatus = "running" | "success" | "failed" | "standby"

export interface MergedCandidate {
  key: string
  rank: number
  providerId: string
  displayName: string
  modelLabel: string
  usedPercent?: number
  status: CandidateStatus
  httpStatus?: number
  ms?: number
  error?: string
}

export interface ProviderCandidateGroup {
  groupKey: string
  providerId: string
  displayName: string
  modelSummary: string
  firstRank: number
  lastRank: number
  items: MergedCandidate[]
  status: CandidateStatus
  bestTry?: MergedCandidate
  avgUsedPercent?: number
}

function inferProviderId(raw?: string): string {
  if (!raw) return ""
  const s = raw.trim()
  if (s.includes("/")) return s.split("/")[0] || s
  return s
}

function buildDecisionNarrative(trace: NormalizedTraceItem, currency: MagpieSettings["currency"], fxRate: number): string {
  const agent = trace.agent || "Agent"
  const target = shortModelName(trace.requestedModel)
  const served = shortModelName(trace.servedModel)
  const groupText = trace.groupName
    ? `经「${trace.groupName}」${trace.groupRouting ? `（${friendlyRoutingMode(trace.groupRouting)}）` : ""}路由组`
    : "经 Magpie 网关"
  const poolText = trace.orderCount > 0 ? `评估 ${trace.orderCount} 路候选` : ""

  if (!trace.done) {
    return `${agent} 请求 ${target}，${groupText}${poolText ? `（${poolText}）` : ""}，正在流式接收 ${served} 响应…`
  }
  if (trace.isError) {
    const errText = trace.error ? `（${trace.error.slice(0, 48)}）` : trace.status ? `（HTTP ${trace.status}）` : ""
    return `${agent} 请求 ${target}，${groupText}尝试 ${Math.max(1, trace.tries.length)} 路后失败${errText}。`
  }
  if (trace.rerouted) {
    const first = trace.tries[0]
    const firstCode = first?.status ? `HTTP ${first.status}` : first?.error || "上游异常"
    return `首跳 ${shortModelName(first?.served || first?.model || first?.id)} 返回 ${firstCode}，已自动改路至第 ${trace.tries.length} 跳 ${served} 并成功送达。`
  }
  const costPart = trace.costUsd > 0 ? ` · ${formatMoney(trace.costUsd, currency, fxRate)}` : ""
  return `${agent} 请求 ${target}，${groupText}${poolText ? `（${poolText}）` : ""}首跳命中 ${served}${costPart}。`
}

export function mergeCandidateLadder(trace: NormalizedTraceItem): MergedCandidate[] {
  const tries = trace.tries ?? []
  const order = trace.order ?? []
  const usedTryIndices = new Set<number>()
  const result: MergedCandidate[] = []

  const matchTry = (item: MagpieTraceOrderItem, idx: number): MagpieTraceTry | undefined => {
    for (let i = 0; i < tries.length; i++) {
      if (usedTryIndices.has(i)) continue
      const t = tries[i]
      if (
        (item.id && t.id && item.id === t.id) ||
        (item.model && t.model && (t.model === item.model || t.model.endsWith(`/${item.model}`))) ||
        (item.provider && t.served && t.served === item.provider)
      ) {
        usedTryIndices.add(i)
        return t
      }
    }
    if (idx < tries.length && !usedTryIndices.has(idx)) {
      usedTryIndices.add(idx)
      return tries[idx]
    }
    return undefined
  }

  order.forEach((item, idx) => {
    const matched = matchTry(item, idx)
    let status: CandidateStatus = "standby"
    if (matched) {
      const failed = Boolean(matched.error) || (matched.status ?? 0) >= 400
      status = !matched.done && !trace.done ? "running" : failed ? "failed" : "success"
    }
    const providerId = item.provider || inferProviderId(item.id || matched?.id || matched?.model)
    result.push({
      key: `${item.id || item.model || providerId || "cand"}-${idx}`,
      rank: idx + 1,
      providerId,
      displayName: item.name || providerId || `候选 #${idx + 1}`,
      modelLabel: shortModelName(matched?.served || item.model || matched?.model || item.id),
      usedPercent: typeof item.used === "number" && Number.isFinite(item.used) ? Math.round(item.used) : undefined,
      status,
      httpStatus: matched?.status,
      ms: matched?.ms,
      error: matched?.error,
    })
  })

  tries.forEach((t, i) => {
    if (usedTryIndices.has(i)) return
    const failed = Boolean(t.error) || (t.status ?? 0) >= 400
    const status: CandidateStatus = !t.done && !trace.done ? "running" : failed ? "failed" : "success"
    const providerId = inferProviderId(t.id || t.model || trace.provider)
    result.push({
      key: `try-${i}-${t.id || t.model || "hop"}`,
      rank: result.length + 1,
      providerId,
      displayName: providerId || `尝试 #${i + 1}`,
      modelLabel: shortModelName(t.served || t.model || t.id),
      status,
      httpStatus: t.status,
      ms: t.ms,
      error: t.error,
    })
  })

  if (result.length === 0) {
    result.push({
      key: "primary-fallback",
      rank: 1,
      providerId: trace.provider || inferProviderId(trace.servedModel),
      displayName: trace.provider || "主上游",
      modelLabel: shortModelName(trace.servedModel),
      status: !trace.done ? "running" : trace.isError ? "failed" : "success",
      httpStatus: trace.status || undefined,
      ms: trace.ms || undefined,
      error: trace.error,
    })
  }

  return result
}

/**
 * Strictly merge candidates by Provider (displayName / providerId),
 * preserving priority order and computing per-group quota/latency aggregates.
 */
export function groupCandidatesByProvider(candidates: MergedCandidate[]): ProviderCandidateGroup[] {
  const map = new Map<string, ProviderCandidateGroup>()
  const ordered: ProviderCandidateGroup[] = []

  const statusPriority: Record<CandidateStatus, number> = {
    running: 4,
    success: 3,
    failed: 2,
    standby: 1,
  }

  for (const cand of candidates) {
    const providerKey = (cand.displayName || cand.providerId || "unknown").trim().toLowerCase()
    let grp = map.get(providerKey)
    if (!grp) {
      grp = {
        groupKey: `${providerKey}::${cand.rank}`,
        providerId: cand.providerId,
        displayName: cand.displayName,
        modelSummary: cand.modelLabel,
        firstRank: cand.rank,
        lastRank: cand.rank,
        items: [],
        status: cand.status,
        bestTry: cand.status !== "standby" ? cand : undefined,
      }
      map.set(providerKey, grp)
      ordered.push(grp)
    }
    grp.items.push(cand)
    grp.lastRank = Math.max(grp.lastRank, cand.rank)
    if (statusPriority[cand.status] > statusPriority[grp.status]) {
      grp.status = cand.status
    }
    if (cand.status !== "standby") {
      if (!grp.bestTry || statusPriority[cand.status] >= statusPriority[grp.bestTry.status]) {
        grp.bestTry = cand
      }
    }
  }

  for (const grp of ordered) {
    const uniqueModels = [...new Set(grp.items.map((i) => i.modelLabel).filter(Boolean))]
    grp.modelSummary =
      uniqueModels.length <= 2
        ? uniqueModels.join(" · ")
        : `${uniqueModels[0]} 等 ${uniqueModels.length} 模型`

    const usedVals = grp.items
      .map((i) => i.usedPercent)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    if (usedVals.length > 0) {
      grp.avgUsedPercent = Math.round(usedVals.reduce((a, b) => a + b, 0) / usedVals.length)
    }
  }

  return ordered
}

// ---------- High-Craft Unified Phase Animator (Single Timer, Zero Idle Wakeups) ----------

/**
 * Isolated single-timer telemetry conductor for the active route topology.
 * Replaces 4 separate setIntervals with 1 synchronized 3-phase pulse that stops completely when idle.
 */
function LiveRouteTopologyFlow(props: {
  agentId: string
  agentIcon?: string
  requestedLabel: string
  groupLabel: string
  routingLabel: string
  upstreamId: string
  upstreamIcon?: string
  upstreamName: string
  servedLabel: string
  accentColor: Color
  active: boolean
  reduceMotion: boolean
  traceId: number
}) {
  const { active, reduceMotion, accentColor } = props
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (!active || reduceMotion) {
      setStep(0)
      return
    }
    const id = setInterval(() => setStep((s: number) => (s + 1) % 3), 680)
    return () => clearInterval(id)
  }, [active, reduceMotion])

  const pulseAnim = reduceMotion ? undefined : Motion.energyPulse()
  const swapAnim = reduceMotion ? undefined : Motion.heroSpring()

  const renderConduit = (color: Color, phaseOffset: number) => {
    const p = (step + phaseOffset) % 3
    return (
      <ZStack alignment="center" frame={{ maxWidth: "infinity", height: 18 }}>
        <Capsule fill={color} opacity={active ? 0.24 : 0.16} frame={{ maxWidth: "infinity", height: 2.5 }} />
        {active ? (
          <HStack spacing={6} alignment="center">
            {[0, 1, 2].map((idx) => {
              const isLead = p === idx
              const isTrail = (p + 2) % 3 === idx
              return (
                <Circle
                  key={idx}
                  fill={color}
                  frame={{ width: isLead ? 6.5 : 4.5, height: isLead ? 6.5 : 4.5 }}
                  opacity={isLead ? 0.98 : isTrail ? 0.48 : 0.18}
                  scaleEffect={isLead ? 1.25 : 0.85}
                  animation={pulseAnim ? { animation: pulseAnim, value: step } : undefined}
                />
              )
            })}
          </HStack>
        ) : (
          <Image
            systemName="chevron.right"
            font={9}
            fontWeight="bold"
            foregroundStyle={color}
            opacity={0.55}
          />
        )}
      </ZStack>
    )
  }

  return (
    <HStack
      alignment="center"
      spacing={8}
      padding={{ vertical: 2 }}
      frame={{ maxWidth: "infinity" }}
      animation={swapAnim ? { animation: swapAnim, value: props.traceId } : undefined}
    >
      {/* Origin: Agent */}
      <VStack alignment="center" spacing={5} frame={{ width: 82 }}>
        <ProviderIcon id={props.agentId} icon={props.agentIcon} name={props.agentId} size={38} />
        <Text font={Type.caption} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
          {props.agentId}
        </Text>
        <Text font={10} foregroundStyle="secondaryLabel" lineLimit={1}>
          {props.requestedLabel}
        </Text>
      </VStack>

      {/* Conduit 1 */}
      {renderConduit(SystemTint.accent, 0)}

      {/* Center: Magpie Radar Hub with dual concentric pulse */}
      <VStack alignment="center" spacing={3} frame={{ width: 64 }}>
        <ZStack frame={{ width: 52, height: 52 }}>
          {active ? (
            <Circle
              stroke={{ shapeStyle: accentColor, strokeStyle: { lineWidth: 1.5 } }}
              opacity={step === 1 ? 0.08 : 0.36}
              scaleEffect={step === 1 ? 1.32 : 0.94}
              animation={pulseAnim ? { animation: pulseAnim, value: step } : undefined}
            />
          ) : null}
          <Circle
            fill={accentColor}
            opacity={active ? (step === 2 ? 0.24 : 0.10) : 0.10}
            scaleEffect={active && step === 2 ? 1.18 : 0.98}
            animation={pulseAnim ? { animation: pulseAnim, value: step } : undefined}
          />
          <Circle
            fill={SystemTint.surface}
            stroke={{ shapeStyle: accentColor, strokeStyle: { lineWidth: 1.5 } }}
            frame={{ width: 40, height: 40 }}
          />
          <ProviderIcon id="magpie" icon="magpie" name="Magpie" size={26} />
        </ZStack>
        <Text font={10.5} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
          {props.groupLabel}
        </Text>
        <Text font={9.5} fontWeight="medium" foregroundStyle={accentColor} lineLimit={1}>
          {props.routingLabel}
        </Text>
      </VStack>

      {/* Conduit 2 */}
      {renderConduit(accentColor, 1)}

      {/* Destination: Winning Upstream */}
      <VStack alignment="center" spacing={5} frame={{ width: 92 }}>
        <ZStack frame={{ width: 42, height: 42 }}>
          {active ? (
            <RoundedRectangle
              cornerRadius={12}
              style="continuous"
              stroke={{ shapeStyle: accentColor, strokeStyle: { lineWidth: 1.6 } }}
              opacity={step === 2 ? 0.85 : 0.28}
              scaleEffect={step === 2 ? 1.07 : 1.0}
              animation={pulseAnim ? { animation: pulseAnim, value: step } : undefined}
            />
          ) : null}
          <ProviderIcon
            id={props.upstreamId}
            icon={props.upstreamIcon}
            name={props.upstreamName}
            size={38}
          />
        </ZStack>
        <Text font={Type.caption} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
          {props.servedLabel}
        </Text>
        <Text font={10} fontWeight="medium" foregroundStyle={accentColor} lineLimit={1}>
          {props.upstreamName}
        </Text>
      </VStack>
    </HStack>
  )
}

function LiveBeaconDot(props: { color: Color; active: boolean; reduceMotion: boolean }) {
  const { color, active, reduceMotion } = props
  const [pulse, setPulse] = useState(false)

  useEffect(() => {
    if (!active || reduceMotion) {
      setPulse(false)
      return
    }
    const id = setInterval(() => setPulse((p: boolean) => !p), 900)
    return () => clearInterval(id)
  }, [active, reduceMotion])

  const anim = reduceMotion ? undefined : Motion.energyPulse()
  return (
    <ZStack frame={{ width: 14, height: 14 }}>
      <Circle
        fill={color}
        opacity={active ? (pulse ? 0.42 : 0.10) : 0.16}
        scaleEffect={active && pulse ? 1.75 : 1.0}
        animation={anim ? { animation: anim, value: pulse } : undefined}
      />
      <Circle fill={color} frame={{ width: 7, height: 7 }} />
    </ZStack>
  )
}

function stageHeroFill(state: "running" | "rerouted" | "error" | "ok") {
  if (state === "error") return heroAccentGradient("#FF3B30")
  if (state === "rerouted") return heroAccentGradient("#FF9500")
  if (state === "running") return heroAccentGradient("#34C759")
  return heroAccentGradient("#5856D6")
}

/**
 * Bespoke Dark/Light adaptive Live Telemetry Command Deck.
 */
export function LiveRouteStage(props: {
  snapshot: DashboardSnapshot
  settings: MagpieSettings
  trace: NormalizedTraceItem | null
  candidates: MergedCandidate[]
  isPinnedHistory: boolean
  activeInFlightCount: number
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  onClearPinnedHistory: () => void
  onOpenTraceDetail: (trace: NormalizedTraceItem, source: string) => void
}) {
  const { snapshot, settings, trace, candidates, isPinnedHistory, activeInFlightCount, zoomNamespace } = props
  const reduceMotion = settings.reduceMotion
  const isRunning = Boolean(trace && !trace.done)

  const stageState: "running" | "rerouted" | "error" | "ok" = !trace
    ? "ok"
    : !trace.done
      ? "running"
      : trace.isError
        ? "error"
        : trace.rerouted
          ? "rerouted"
          : "ok"

  const accentColor: Color =
    stageState === "error"
      ? SystemTint.danger
      : stageState === "rerouted"
        ? SystemTint.warn
        : stageState === "running"
          ? SystemTint.good
          : SystemTint.accent

  if (!trace) {
    return (
      <HeroGlassCard fill={stageHeroFill("ok")} padding={16} spacing={14}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <HStack spacing={7} alignment="center">
            <LiveBeaconDot color={SystemTint.good} active={false} reduceMotion={reduceMotion} />
            <Text font={Type.subhead} fontWeight="bold" foregroundStyle="label">
              实时路由雷达 · 待机监听中
            </Text>
          </HStack>
          <Spacer />
          <Text
            font={Type.micro}
            fontWeight="semibold"
            foregroundStyle={SystemTint.accent}
            padding={{ horizontal: 8, vertical: 3.5 }}
            background={<Capsule fill={SystemTint.badgeBg} />}
          >
            自适应追踪
          </Text>
        </HStack>

        <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={2}>
          当 Codex、Claude Code 或其他 Agent 发起请求时，将实时呈现流光拓扑、自动改路与候选池优选度。
        </Text>
      </HeroGlassCard>
    )
  }

  const winnerCandidate =
    candidates.find((c) => c.status === "running") ||
    candidates.find((c) => c.status === "success") ||
    candidates[0]
  const resolvedUpstreamProviderId =
    winnerCandidate?.providerId || trace.provider || inferProviderId(trace.servedModel)
  const resolvedUpstreamIcon =
    snapshot.iconMap[resolvedUpstreamProviderId] || trace.providerIcon || snapshot.iconMap[trace.provider]

  const narrative = buildDecisionNarrative(trace, settings.currency, snapshot.fxRate)
  const detailSource = `trace-stage:${trace.id}`
  const statusBadgeText = !trace.done
    ? activeInFlightCount > 1
      ? `${activeInFlightCount} 路并发 · 2s`
      : "流式执行中"
    : trace.isError
      ? `HTTP ${trace.status || "ERR"}`
      : trace.rerouted
        ? `改路 ×${trace.tries.length}`
        : `HTTP ${trace.status || 200}`

  const roll = Motion.metricRoll()

  return (
    <HeroGlassCard fill={stageHeroFill(stageState)} padding={16} spacing={14}>
      {/* Top Status & Action Bar */}
      <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
        <HStack spacing={7} alignment="center">
          <LiveBeaconDot color={accentColor} active={isRunning} reduceMotion={reduceMotion} />
          <Text font={Type.caption} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
            {isPinnedHistory
              ? `轨迹回放 · ${formatClockHHMMSS(trace.time)}`
              : isRunning
                ? "LIVE · 实时路由执行中"
                : `最新路由 · ${formatClockHHMMSS(trace.time)}`}
          </Text>
        </HStack>
        <Spacer />
        {isPinnedHistory ? (
          <Button
            buttonStyle="plain"
            action={() => {
              hapticSelection()
              runWithSpring(() => props.onClearPinnedHistory(), Motion.tactile())
            }}
          >
            <HStack
              spacing={4}
              alignment="center"
              padding={{ horizontal: 9, vertical: 4 }}
              background={<Capsule fill={SystemTint.accent} opacity={0.18} />}
            >
              <Image systemName="dot.radiowaves.left.and.right" font={10} foregroundStyle={SystemTint.accent} />
              <Text font={Type.micro} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
                回到实时
              </Text>
            </HStack>
          </Button>
        ) : (
          <Text
            font={Type.micro}
            fontWeight="semibold"
            foregroundStyle={accentColor}
            monospacedDigit={true}
            padding={{ horizontal: 9, vertical: 4 }}
            background={<Capsule fill={accentColor} opacity={0.16} />}
          >
            {statusBadgeText}
          </Text>
        )}
      </HStack>

      {/* Synchronized Fiber-Optic Route Flow */}
      <LiveRouteTopologyFlow
        agentId={trace.agent}
        agentIcon={trace.agentIcon || snapshot.iconMap[trace.agent]}
        requestedLabel={shortModelName(trace.requestedModel)}
        groupLabel={trace.groupName || "Magpie"}
        routingLabel={trace.groupRouting ? friendlyRoutingMode(trace.groupRouting) : trace.rerouted ? "自动改路" : "智能路由"}
        upstreamId={resolvedUpstreamProviderId}
        upstreamIcon={resolvedUpstreamIcon}
        upstreamName={winnerCandidate?.displayName || trace.provider || "上游"}
        servedLabel={shortModelName(trace.servedModel)}
        accentColor={accentColor}
        active={isRunning}
        reduceMotion={reduceMotion}
        traceId={trace.id}
      />

      {/* Integrated 3-Column Hairline Telemetry Dock */}
      <HStack
        alignment="center"
        spacing={0}
        padding={{ horizontal: 8, vertical: 10 }}
        frame={{ maxWidth: "infinity" }}
        background={<RoundedRectangle cornerRadius={Radius.inner} style="continuous" fill={SystemTint.badgeBg} />}
      >
        <VStack alignment="center" spacing={2} frame={{ maxWidth: "infinity" }}>
          <Text font={10} foregroundStyle="secondaryLabel">
            耗时
          </Text>
          <Text
            font={Type.subhead}
            fontWeight="bold"
            fontDesign="rounded"
            monospacedDigit={true}
            foregroundStyle={isRunning ? accentColor : "label"}
            lineLimit={1}
            contentTransition={roll ? "numericText" : undefined}
          >
            {isRunning ? "流式中…" : formatLatency(trace.ms)}
          </Text>
        </VStack>

        <Hairline vertical={true} height={26} />

        <VStack alignment="center" spacing={2} frame={{ maxWidth: "infinity" }}>
          <Text font={10} foregroundStyle="secondaryLabel">
            {trace.tokens > 0 ? "吞吐" : "推理强度"}
          </Text>
          <Text
            font={Type.subhead}
            fontWeight="bold"
            fontDesign="rounded"
            monospacedDigit={true}
            foregroundStyle="label"
            lineLimit={1}
          >
            {trace.tokens > 0 ? formatTokensCompact(trace.tokens) : trace.effort || "标准"}
          </Text>
        </VStack>

        <Hairline vertical={true} height={26} />

        <VStack alignment="center" spacing={2} frame={{ maxWidth: "infinity" }}>
          <Text font={10} foregroundStyle="secondaryLabel">
            {trace.costUsd > 0 ? "费用" : "候选跳数"}
          </Text>
          <Text
            font={Type.subhead}
            fontWeight="bold"
            fontDesign="rounded"
            monospacedDigit={true}
            foregroundStyle="label"
            lineLimit={1}
          >
            {trace.costUsd > 0
              ? formatMoney(trace.costUsd, settings.currency, snapshot.fxRate)
              : `${Math.max(1, trace.tries.length)} / ${Math.max(trace.orderCount, 1)}`}
          </Text>
        </VStack>
      </HStack>

      {/* Decision Narrative + Level-2 Drilldown */}
      <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
        <Text font={Type.caption} foregroundStyle="secondaryLabel" lineSpacing={2} lineLimit={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
          {narrative}
        </Text>
        <Button
          buttonStyle="plain"
          matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: detailSource } : undefined}
          action={() => {
            hapticLight()
            props.onOpenTraceDetail(trace, detailSource)
          }}
        >
          <HStack
            spacing={3}
            alignment="center"
            padding={{ horizontal: 9, vertical: 5 }}
            background={<Capsule fill={SystemTint.accent} opacity={0.14} />}
          >
            <Text font={Type.micro} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
              诊断
            </Text>
            <Image systemName="chevron.right" font={9} foregroundStyle={SystemTint.accent} />
          </HStack>
        </Button>
      </HStack>
    </HeroGlassCard>
  )
}

/**
 * Silky 120Hz expandable Provider Candidate Pool.
 * Uses a single inset VStack of SurfaceCards instead of separate List cells so SwiftUI
 * animates accordion height expansion/collapse with buttery spring physics and zero cell-reload snap.
 */
export function CandidateProviderPoolSection(props: {
  snapshot: DashboardSnapshot
  candidates: MergedCandidate[]
}) {
  const { snapshot, candidates } = props
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null)
  const [showAllGroups, setShowAllGroups] = useState(false)
  const discAnim = Motion.disclosure()
  const drawerTransition = Motion.drawerTransition()

  const groups = useMemo(() => groupCandidatesByProvider(candidates), [candidates])
  const visibleGroups = showAllGroups ? groups : groups.slice(0, 8)

  if (groups.length === 0) return null

  return (
    <Section
      header={
        <HStack>
          <Text>{`供应商优选池 (${groups.length} 家 · ${candidates.length} 路)`}</Text>
          <Spacer />
          <Text font={Type.micro} foregroundStyle="secondaryLabel">
            按提供商合并 · 算法优选分
          </Text>
        </HStack>
      }
    >
      <VStack
        {...insetListRowProps()}
        spacing={8}
        animation={discAnim ? { animation: discAnim, value: `${expandedGroupKey ?? "none"}:${showAllGroups}` } : undefined}
      >
        {visibleGroups.map((grp, grpIdx) => {
          const open = expandedGroupKey === grp.groupKey
          const canExpand = grp.items.length > 1 || Boolean(grp.bestTry?.error)
          const tone: Color =
            grp.status === "running"
              ? SystemTint.info
              : grp.status === "success"
                ? SystemTint.good
                : grp.status === "failed"
                  ? SystemTint.danger
                  : "tertiaryLabel"
          const isHighlighted = grp.status !== "standby"
          const rankLabel =
            grp.firstRank === grp.lastRank ? `#${grp.firstRank}` : `#${grp.firstRank}-${grp.lastRank}`

          const rightPill =
            grp.status === "running"
              ? "流式中"
              : grp.status === "success" && grp.bestTry
                ? `${grp.bestTry.httpStatus || 200} · ${formatLatency(grp.bestTry.ms ?? 0)}`
                : grp.status === "failed" && grp.bestTry
                  ? `${grp.bestTry.httpStatus || "失败"} · ${formatLatency(grp.bestTry.ms ?? 0)}`
                  : grp.avgUsedPercent !== undefined
                    ? `${grp.items.length > 1 ? "均用" : "已用"} ${grp.avgUsedPercent}%`
                    : "候补"

          const remainPct = grp.avgUsedPercent !== undefined ? Math.max(0, 100 - grp.avgUsedPercent) : null
          const affinity = computeProviderAffinity({
            firstRank: grp.firstRank,
            status: grp.status,
            avgUsedPercent: grp.avgUsedPercent,
            latencyMs: grp.bestTry?.ms,
            itemCount: grp.items.length,
          })

          return (
            <SurfaceCard key={grp.groupKey} padding={12} spacing={0}>
              <Button
                buttonStyle="plain"
                disabled={!canExpand}
                action={() => {
                  if (!canExpand) return
                  hapticSelection()
                  runWithSpring(
                    () => setExpandedGroupKey((cur: string | null) => (cur === grp.groupKey ? null : grp.groupKey)),
                    discAnim
                  )
                }}
              >
                <VStack alignment="leading" spacing={7} frame={{ maxWidth: "infinity" }}>
                  <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
                    <ProviderIcon
                      id={grp.providerId}
                      icon={snapshot.iconMap[grp.providerId]}
                      name={grp.displayName}
                      size={32}
                    />
                    <VStack alignment="leading" spacing={2.5} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                      <HStack spacing={5} alignment="center">
                        <Text font={Type.subhead} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
                          {grp.displayName}
                        </Text>
                        <Text
                          font={9.5}
                          fontWeight="semibold"
                          monospacedDigit={true}
                          foregroundStyle={isHighlighted ? tone : "secondaryLabel"}
                          padding={{ horizontal: 5, vertical: 1.5 }}
                          background={
                            <Capsule
                              fill={isHighlighted ? tone : SystemTint.badgeBg}
                              opacity={isHighlighted ? 0.16 : 1}
                            />
                          }
                          lineLimit={1}
                        >
                          {grp.items.length > 1 ? `${rankLabel} · ${grp.items.length} 路` : rankLabel}
                        </Text>
                        <Text
                          font={9.5}
                          fontWeight="semibold"
                          monospacedDigit={true}
                          foregroundStyle={affinity.color}
                          padding={{ horizontal: 5, vertical: 1.5 }}
                          background={<Capsule fill={affinity.color} opacity={0.13} />}
                          lineLimit={1}
                        >
                          {affinity.label}
                        </Text>
                      </HStack>
                      <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
                        {grp.modelSummary}
                      </Text>
                    </VStack>

                    <Text
                      font={Type.micro}
                      fontWeight={isHighlighted ? "semibold" : "medium"}
                      monospacedDigit={true}
                      foregroundStyle={isHighlighted ? tone : "secondaryLabel"}
                      padding={{ horizontal: 7, vertical: 3 }}
                      background={
                        <Capsule
                          fill={isHighlighted ? tone : SystemTint.badgeBg}
                          opacity={isHighlighted ? 0.16 : 1}
                        />
                      }
                      lineLimit={1}
                    >
                      {rightPill}
                    </Text>

                    {canExpand ? (
                      <Image
                        systemName="chevron.down"
                        font={10.5}
                        fontWeight="semibold"
                        foregroundStyle={open ? SystemTint.accent : "tertiaryLabel"}
                        rotationEffect={open ? 180 : 0}
                        animation={discAnim ? { animation: discAnim, value: open } : undefined}
                      />
                    ) : null}
                  </HStack>

                  {remainPct !== null ? (
                    <QuotaProgressBar
                      fraction={remainPct / 100}
                      tint={isHighlighted ? tone : remainingQuotaColor(remainPct, remainPct <= 0)}
                      height={4.5}
                      delayMs={Math.min(240, grpIdx * 32)}
                    />
                  ) : null}
                </VStack>
              </Button>

              {open ? (
                <VStack
                  alignment="leading"
                  spacing={7}
                  padding={{ top: 10, bottom: 2, leading: 6, trailing: 2 }}
                  frame={{ maxWidth: "infinity", alignment: "leading" }}
                  transition={drawerTransition}
                  clipped={true}
                >
                  <Hairline />
                  {grp.items.map((item, subIdx) => {
                    const itemTone: Color =
                      item.status === "running"
                        ? SystemTint.info
                        : item.status === "success"
                          ? SystemTint.good
                          : item.status === "failed"
                            ? SystemTint.danger
                            : "secondaryLabel"
                    const itemState =
                      item.status === "running"
                        ? "流式中…"
                        : item.status === "success"
                          ? `${item.httpStatus || 200} · ${formatLatency(item.ms ?? 0)}`
                          : item.status === "failed"
                            ? `${item.httpStatus || "失败"} · ${formatLatency(item.ms ?? 0)}`
                            : item.usedPercent !== undefined
                              ? `已用 ${item.usedPercent}%`
                              : "候补"

                    return (
                      <VStack key={item.key} alignment="leading" spacing={4} padding={{ top: 2 }} frame={{ maxWidth: "infinity" }}>
                        <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
                          <Text font={Type.micro} fontWeight="bold" foregroundStyle="secondaryLabel" monospacedDigit={true} frame={{ width: 24 }}>
                            {`#${item.rank}`}
                          </Text>
                          <VStack alignment="leading" spacing={1} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                            <Text font={Type.caption} fontWeight={item.status !== "standby" ? "semibold" : "regular"} foregroundStyle="label" lineLimit={1}>
                              {item.modelLabel}
                            </Text>
                            {item.error ? (
                              <Text font={10} foregroundStyle={SystemTint.danger} lineLimit={1}>
                                {item.error}
                              </Text>
                            ) : null}
                          </VStack>
                          <Text font={Type.micro} fontWeight={item.status !== "standby" ? "semibold" : "regular"} foregroundStyle={itemTone} monospacedDigit={true}>
                            {itemState}
                          </Text>
                        </HStack>
                        {item.usedPercent !== undefined ? (
                          <VStack padding={{ leading: 32 }}>
                            <QuotaProgressBar
                              fraction={Math.max(0, 100 - item.usedPercent) / 100}
                              tint={item.status !== "standby" ? itemTone : remainingQuotaColor(100 - item.usedPercent, item.usedPercent >= 100)}
                              height={3.5}
                              delayMs={subIdx * 28}
                            />
                          </VStack>
                        ) : null}
                      </VStack>
                    )
                  })}
                </VStack>
              ) : null}
            </SurfaceCard>
          )
        })}

        {groups.length > 8 ? (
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
                  {showAllGroups ? "收起其余供应商" : `展开全部 ${groups.length} 家供应商（共 ${candidates.length} 路）`}
                </Text>
                <Image
                  systemName="chevron.down"
                  font={10}
                  foregroundStyle={SystemTint.accent}
                  rotationEffect={showAllGroups ? 180 : 0}
                  animation={discAnim ? { animation: discAnim, value: showAllGroups } : undefined}
                />
                <Spacer />
              </HStack>
            </SurfaceCard>
          </Button>
        ) : null}
      </VStack>
    </Section>
  )
}
