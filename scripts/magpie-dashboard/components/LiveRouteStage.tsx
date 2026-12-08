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
import { heroAccentGradient, Radius, remainingQuotaColor, SystemTint, Type } from "../utils/theme"
import { QuotaProgressBar } from "./Primitives"
import { ProviderIcon } from "./ProviderIcon"
import { Hairline, HeroGlassCard } from "./Surface"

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
 * e.g. all ChatGPT models/accounts fold into one clean "ChatGPT" group,
 * all WorkBuddy accounts fold into one "WorkBuddy" group, preserving priority order.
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

// ---------- Silky Isolated Leaf Animators ----------

function LiveBeaconDot(props: { color: Color; active: boolean; reduceMotion: boolean }) {
  const { color, active, reduceMotion } = props
  const [pulse, setPulse] = useState(false)

  useEffect(() => {
    if (!active || reduceMotion) {
      setPulse(false)
      return
    }
    const id = setInterval(() => setPulse((p: boolean) => !p), 820)
    return () => clearInterval(id)
  }, [active, reduceMotion])

  const anim = reduceMotion ? undefined : Motion.heroSpring()
  return (
    <ZStack frame={{ width: 14, height: 14 }}>
      <Circle
        fill={color}
        opacity={active ? (pulse ? 0.42 : 0.10) : 0.18}
        scaleEffect={active && pulse ? 1.75 : 1.0}
        animation={anim ? { animation: anim, value: pulse } : undefined}
      />
      <Circle fill={color} frame={{ width: 7, height: 7 }} />
    </ZStack>
  )
}

/**
 * Smooth sweeping fiber-optic beam: a luminous capsule glides across a subtle conduit track.
 */
function LiveSweepConduit(props: { color: Color; active: boolean; reduceMotion: boolean; reverseDelay?: boolean }) {
  const { color, active, reduceMotion, reverseDelay = false } = props
  const [phase, setPhase] = useState(reverseDelay ? 1 : 0)

  useEffect(() => {
    if (!active || reduceMotion) {
      setPhase(0)
      return
    }
    const id = setInterval(() => setPhase((p: number) => (p === 0 ? 1 : 0)), 780)
    return () => clearInterval(id)
  }, [active, reduceMotion])

  const anim = reduceMotion ? undefined : Motion.fluidProgress()

  return (
    <ZStack alignment="center" frame={{ maxWidth: "infinity", height: 18 }}>
      <Capsule
        fill={color}
        opacity={active ? 0.24 : 0.18}
        frame={{ maxWidth: "infinity", height: 3 }}
      />
      {active ? (
        <Capsule
          fill={color}
          frame={{ width: 22, height: 4 }}
          offset={{ x: phase === 1 ? 14 : -14, y: 0 }}
          opacity={phase === 1 ? 0.95 : 0.45}
          animation={anim ? { animation: anim, value: phase } : undefined}
        />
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

function LiveMagpieHub(props: { color: Color; active: boolean; reduceMotion: boolean }) {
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

  const anim = reduceMotion ? undefined : Motion.heroSpring()
  return (
    <ZStack frame={{ width: 50, height: 50 }}>
      <Circle
        fill={color}
        opacity={active ? (pulse ? 0.26 : 0.08) : 0.12}
        scaleEffect={active && pulse ? 1.24 : 0.98}
        animation={anim ? { animation: anim, value: pulse } : undefined}
      />
      <Circle
        fill={SystemTint.surface}
        stroke={{ shapeStyle: color, strokeStyle: { lineWidth: 1.5 } }}
        frame={{ width: 40, height: 40 }}
      />
      <ProviderIcon id="magpie" icon="magpie" name="Magpie" size={26} />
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
            <LiveBeaconDot color={SystemTint.good} active={true} reduceMotion={reduceMotion} />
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
            2s 自动追踪
          </Text>
        </HStack>

        <HStack alignment="center" spacing={10} padding={{ vertical: 4 }} frame={{ maxWidth: "infinity" }}>
          <VStack alignment="center" spacing={5} frame={{ width: 82 }}>
            <ZStack frame={{ width: 42, height: 42 }}>
              <RoundedRectangle cornerRadius={12} style="continuous" fill={SystemTint.badgeBg} />
              <Image systemName="terminal" font={17} foregroundStyle="secondaryLabel" />
            </ZStack>
            <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
              Agent
            </Text>
          </VStack>
          <LiveSweepConduit color={SystemTint.accent} active={false} reduceMotion={reduceMotion} />
          <VStack alignment="center" spacing={4} frame={{ width: 64 }}>
            <LiveMagpieHub color={SystemTint.accent} active={false} reduceMotion={reduceMotion} />
            <Text font={Type.micro} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
              Magpie
            </Text>
          </VStack>
          <LiveSweepConduit color={SystemTint.good} active={false} reduceMotion={reduceMotion} reverseDelay={true} />
          <VStack alignment="center" spacing={5} frame={{ width: 82 }}>
            <ZStack frame={{ width: 42, height: 42 }}>
              <RoundedRectangle cornerRadius={12} style="continuous" fill={SystemTint.badgeBg} />
              <Image systemName="cpu" font={17} foregroundStyle="secondaryLabel" />
            </ZStack>
            <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
              上游池
            </Text>
          </VStack>
        </HStack>

        <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={2}>
          当 Codex、Claude Code 或其他 Agent 发起请求时，将实时呈现流量路径、自动改路与供应商池状态。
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

  const swapAnim = reduceMotion ? undefined : Motion.heroSpring()
  const roll = Motion.metricRoll()

  return (
    <HeroGlassCard fill={stageHeroFill(stageState)} padding={16} spacing={14}>
      {/* Top Status & Action Bar */}
      <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
        <HStack spacing={7} alignment="center">
          <LiveBeaconDot color={accentColor} active={isRunning || !isPinnedHistory} reduceMotion={reduceMotion} />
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

      {/* Architectural Horizontal Route Flow */}
      <HStack
        alignment="center"
        spacing={8}
        padding={{ vertical: 2 }}
        frame={{ maxWidth: "infinity" }}
        animation={swapAnim ? { animation: swapAnim, value: trace.id } : undefined}
      >
        {/* Origin: Agent */}
        <VStack alignment="center" spacing={5} frame={{ width: 82 }}>
          <ProviderIcon
            id={trace.agent}
            icon={trace.agentIcon || snapshot.iconMap[trace.agent]}
            name={trace.agent}
            size={38}
          />
          <Text font={Type.caption} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
            {trace.agent}
          </Text>
          <Text font={10} foregroundStyle="secondaryLabel" lineLimit={1}>
            {shortModelName(trace.requestedModel)}
          </Text>
        </VStack>

        {/* Sweeping Conduit 1 */}
        <LiveSweepConduit
          color={SystemTint.accent}
          active={isRunning}
          reduceMotion={reduceMotion}
        />

        {/* Center: Magpie Router Hub */}
        <VStack alignment="center" spacing={3} frame={{ width: 64 }}>
          <LiveMagpieHub
            color={accentColor}
            active={isRunning}
            reduceMotion={reduceMotion}
          />
          <Text font={10.5} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
            {trace.groupName || "Magpie"}
          </Text>
          <Text font={9.5} fontWeight="medium" foregroundStyle={accentColor} lineLimit={1}>
            {trace.groupRouting ? friendlyRoutingMode(trace.groupRouting) : trace.rerouted ? "自动改路" : "智能路由"}
          </Text>
        </VStack>

        {/* Sweeping Conduit 2 */}
        <LiveSweepConduit
          color={accentColor}
          active={isRunning}
          reduceMotion={reduceMotion}
          reverseDelay={true}
        />

        {/* Destination: Winning Upstream */}
        <VStack alignment="center" spacing={5} frame={{ width: 92 }}>
          <ProviderIcon
            id={resolvedUpstreamProviderId}
            icon={resolvedUpstreamIcon}
            name={winnerCandidate?.displayName || trace.provider || trace.servedModel}
            size={38}
          />
          <Text font={Type.caption} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
            {shortModelName(trace.servedModel)}
          </Text>
          <Text font={10} fontWeight="medium" foregroundStyle={accentColor} lineLimit={1}>
            {winnerCandidate?.displayName || trace.provider || "上游"}
          </Text>
        </VStack>
      </HStack>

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
 * Native virtualized List Section merging all candidates strictly by Provider.
 * E.g. ChatGPT (gpt-6.2-astra + gpt-6.2-sol) becomes ONE crisp group with expandable sub-rows.
 */
export function CandidateProviderPoolSection(props: {
  snapshot: DashboardSnapshot
  candidates: MergedCandidate[]
}) {
  const { snapshot, candidates } = props
  const [expandedGroupKey, setExpandedGroupKey] = useState<string | null>(null)
  const [showAllGroups, setShowAllGroups] = useState(false)
  const discAnim = Motion.disclosure()

  const groups = useMemo(() => groupCandidatesByProvider(candidates), [candidates])
  const visibleGroups = showAllGroups ? groups : groups.slice(0, 6)

  if (groups.length === 0) return null

  return (
    <Section
      header={
        <HStack>
          <Text>{`供应商候选池 (${groups.length} 家 · ${candidates.length} 路)`}</Text>
          <Spacer />
          <Text font={Type.micro} foregroundStyle="secondaryLabel">
            已按提供商合并
          </Text>
        </HStack>
      }
    >
      {visibleGroups.map((grp) => {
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

        return (
          <VStack
            key={grp.groupKey}
            alignment="leading"
            spacing={0}
            animation={discAnim ? { animation: discAnim, value: open } : undefined}
          >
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
              <VStack alignment="leading" spacing={6} padding={{ vertical: 4 }} frame={{ maxWidth: "infinity" }}>
                <HStack alignment="center" spacing={10} frame={{ maxWidth: "infinity" }}>
                  <ProviderIcon
                    id={grp.providerId}
                    icon={snapshot.iconMap[grp.providerId]}
                    name={grp.displayName}
                    size={30}
                  />
                  <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                    <HStack spacing={6} alignment="center">
                      <Text
                        font={Type.subhead}
                        fontWeight="bold"
                        foregroundStyle={isHighlighted ? "label" : "label"}
                        lineLimit={1}
                      >
                        {grp.displayName}
                      </Text>
                      <Text
                        font={9.5}
                        fontWeight="semibold"
                        monospacedDigit={true}
                        foregroundStyle={isHighlighted ? tone : "secondaryLabel"}
                        padding={{ horizontal: 5.5, vertical: 1.5 }}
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
                      font={10}
                      foregroundStyle="tertiaryLabel"
                      rotationEffect={open ? -180 : 0}
                    />
                  ) : null}
                </HStack>

                {remainPct !== null ? (
                  <QuotaProgressBar
                    fraction={remainPct / 100}
                    tint={isHighlighted ? tone : remainingQuotaColor(remainPct, remainPct <= 0)}
                    animated={false}
                  />
                ) : null}
              </VStack>
            </Button>

            {open ? (
              <VStack
                alignment="leading"
                spacing={7}
                padding={{ top: 6, bottom: 4, leading: 40, trailing: 2 }}
                frame={{ maxWidth: "infinity", alignment: "leading" }}
                transition={Motion.disclosureTransition()}
              >
                {grp.items.map((item) => {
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
                    <HStack key={item.key} alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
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
                  )
                })}
              </VStack>
            ) : null}
          </VStack>
        )
      })}

      {groups.length > 6 ? (
        <Button
          buttonStyle="plain"
          action={() => {
            hapticSelection()
            runWithSpring(() => setShowAllGroups((v: boolean) => !v), discAnim)
          }}
        >
          <HStack spacing={5} alignment="center" frame={{ maxWidth: "infinity" }} padding={{ vertical: 2 }}>
            <Text font={Type.caption} fontWeight="medium" foregroundStyle={SystemTint.accent}>
              {showAllGroups ? "收起其余供应商" : `展开全部 ${groups.length} 家供应商（共 ${candidates.length} 路）`}
            </Text>
            <Image
              systemName="chevron.down"
              font={10}
              foregroundStyle={SystemTint.accent}
              rotationEffect={showAllGroups ? -180 : 0}
            />
          </HStack>
        </Button>
      ) : null}
    </Section>
  )
}
