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
  gradient,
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
import { Radius, SystemTint, Type } from "../utils/theme"
import { ProviderIcon } from "./ProviderIcon"
import { HeroGlassCard } from "./Surface"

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
  modelLabel: string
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
 * Group identical (provider + model) candidates in priority order so 55 raw accounts
 * collapse into ~6-8 clean, structured Provider Pool groups.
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
    const key = `${cand.providerId.toLowerCase()}::${cand.displayName.toLowerCase()}::${cand.modelLabel.toLowerCase()}`
    let grp = map.get(key)
    if (!grp) {
      grp = {
        groupKey: `${key}::${cand.rank}`,
        providerId: cand.providerId,
        displayName: cand.displayName,
        modelLabel: cand.modelLabel,
        firstRank: cand.rank,
        lastRank: cand.rank,
        items: [],
        status: cand.status,
        bestTry: cand.status !== "standby" ? cand : undefined,
      }
      map.set(key, grp)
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
    const usedVals = grp.items
      .map((i) => i.usedPercent)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v))
    if (usedVals.length > 0) {
      grp.avgUsedPercent = Math.round(usedVals.reduce((a, b) => a + b, 0) / usedVals.length)
    }
  }

  return ordered
}

// ---------- Isolated Zero-Jank Leaf Animators ----------

function LiveBeaconDot(props: { color: Color; active: boolean; reduceMotion: boolean }) {
  const { color, active, reduceMotion } = props
  const [pulse, setPulse] = useState(false)

  useEffect(() => {
    if (!active || reduceMotion) {
      setPulse(false)
      return
    }
    const id = setInterval(() => setPulse((p: boolean) => !p), 760)
    return () => clearInterval(id)
  }, [active, reduceMotion])

  const anim = reduceMotion ? undefined : Motion.heroSpring()
  return (
    <ZStack frame={{ width: 14, height: 14 }}>
      <Circle
        fill={color}
        opacity={active ? (pulse ? 0.36 : 0.12) : 0.16}
        scaleEffect={active && pulse ? 1.65 : 1.0}
        animation={anim ? { animation: anim, value: pulse } : undefined}
      />
      <Circle fill={color} frame={{ width: 7, height: 7 }} />
    </ZStack>
  )
}

function LiveFlowBeam(props: { color: Color; active: boolean; reduceMotion: boolean; phaseOffset?: number }) {
  const { color, active, reduceMotion, phaseOffset = 0 } = props
  const [phase, setPhase] = useState(phaseOffset)

  useEffect(() => {
    if (!active || reduceMotion) return
    const id = setInterval(() => setPhase((p: number) => (p + 1) % 4), 460)
    return () => clearInterval(id)
  }, [active, reduceMotion])

  const dots = [0, 1, 2, 3]
  const anim = reduceMotion ? undefined : Motion.metricRoll()

  return (
    <ZStack alignment="center" frame={{ maxWidth: "infinity", height: 20 }}>
      <Capsule
        fill={color}
        opacity={active ? 0.30 : 0.22}
        frame={{ maxWidth: "infinity", height: 2.5 }}
      />
      <HStack spacing={6} alignment="center">
        {dots.map((idx) => {
          const head = active && idx === phase
          const trail = active && idx === (phase + 3) % 4
          return (
            <Circle
              key={idx}
              fill={color}
              frame={{ width: 5, height: 5 }}
              scaleEffect={head ? 1.45 : trail ? 1.1 : 0.82}
              opacity={active ? (head ? 1 : trail ? 0.65 : 0.28) : 0.45}
              animation={anim ? { animation: anim, value: phase } : undefined}
            />
          )
        })}
        <Image
          systemName="chevron.right"
          font={9.5}
          fontWeight="bold"
          foregroundStyle={color}
          opacity={active ? 0.95 : 0.6}
        />
      </HStack>
    </ZStack>
  )
}

function LiveHubBadge(props: {
  color: Color
  active: boolean
  rerouted: boolean
  reduceMotion: boolean
}) {
  const { color, active, rerouted, reduceMotion } = props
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
    <ZStack frame={{ width: 48, height: 48 }}>
      <Circle
        fill={color}
        opacity={active ? (pulse ? 0.24 : 0.08) : 0.12}
        scaleEffect={active && pulse ? 1.2 : 1.0}
        animation={anim ? { animation: anim, value: pulse } : undefined}
      />
      <Circle
        fill={SystemTint.surface}
        stroke={{ shapeStyle: color, strokeStyle: { lineWidth: 1.5 } }}
        frame={{ width: 38, height: 38 }}
      />
      <Image
        systemName={rerouted ? "arrow.triangle.branch" : "point.3.connected.trianglepath.dotted"}
        font={15}
        fontWeight="semibold"
        foregroundStyle={color}
      />
    </ZStack>
  )
}

function crispCardTint(state: "running" | "rerouted" | "error" | "ok") {
  if (state === "error") {
    return gradient("linear", {
      colors: [{ color: "#FF3B30", opacity: 0.11 }, { color: "#FF9500", opacity: 0.03 }, { color: "clear" }],
      startPoint: "topLeading",
      endPoint: "bottomTrailing",
    })
  }
  if (state === "rerouted") {
    return gradient("linear", {
      colors: [{ color: "#FF9500", opacity: 0.11 }, { color: "#5856D6", opacity: 0.03 }, { color: "clear" }],
      startPoint: "topLeading",
      endPoint: "bottomTrailing",
    })
  }
  if (state === "running") {
    return gradient("linear", {
      colors: [{ color: "#34C759", opacity: 0.12 }, { color: "#007AFF", opacity: 0.04 }, { color: "clear" }],
      startPoint: "topLeading",
      endPoint: "bottomTrailing",
    })
  }
  return gradient("linear", {
    colors: [{ color: "#5856D6", opacity: 0.09 }, { color: "#007AFF", opacity: 0.03 }, { color: "clear" }],
    startPoint: "topLeading",
    endPoint: "bottomTrailing",
  })
}

/**
 * Compact, bright, zero-jank Hero Topology Stage card.
 * Keeps all animations isolated in tiny leaf nodes so the parent card never stutters.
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
      <HeroGlassCard fill={crispCardTint("ok")} padding={16} spacing={12}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <HStack spacing={6} alignment="center">
            <LiveBeaconDot color={SystemTint.good} active={true} reduceMotion={reduceMotion} />
            <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label">
              实时路由雷达 · 待机监听中
            </Text>
          </HStack>
          <Spacer />
          <Text
            font={Type.micro}
            fontWeight="medium"
            foregroundStyle="secondaryLabel"
            padding={{ horizontal: 8, vertical: 3 }}
            background={<Capsule fill={SystemTint.badgeBg} />}
          >
            2s 自动追踪
          </Text>
        </HStack>

        <HStack alignment="center" spacing={6} padding={{ vertical: 6 }} frame={{ maxWidth: "infinity" }}>
          <VStack alignment="center" spacing={5} frame={{ width: 84 }}>
            <ZStack frame={{ width: 38, height: 38 }}>
              <RoundedRectangle cornerRadius={11} fill={SystemTint.badgeBg} />
              <Image systemName="terminal" font={16} foregroundStyle="secondaryLabel" />
            </ZStack>
            <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
              Agent
            </Text>
          </VStack>
          <LiveFlowBeam color={SystemTint.accent} active={false} reduceMotion={reduceMotion} />
          <VStack alignment="center" spacing={4} frame={{ width: 64 }}>
            <LiveHubBadge color={SystemTint.accent} active={false} rerouted={false} reduceMotion={reduceMotion} />
            <Text font={Type.micro} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
              Magpie
            </Text>
          </VStack>
          <LiveFlowBeam color={SystemTint.good} active={false} reduceMotion={reduceMotion} phaseOffset={2} />
          <VStack alignment="center" spacing={5} frame={{ width: 84 }}>
            <ZStack frame={{ width: 38, height: 38 }}>
              <RoundedRectangle cornerRadius={11} fill={SystemTint.badgeBg} />
              <Image systemName="cpu" font={16} foregroundStyle="secondaryLabel" />
            </ZStack>
            <Text font={Type.micro} foregroundStyle="secondaryLabel" lineLimit={1}>
              上游模型池
            </Text>
          </VStack>
        </HStack>

        <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={2}>
          当 Codex、Claude Code 或其他 Agent 发起请求时，将实时呈现流量路径、自动改路与供应商候选池。
        </Text>
      </HeroGlassCard>
    )
  }

  // Resolve the true winning upstream provider (fixes Codex icon showing for Antigravity/Gemini)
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
    ? "流式生成中"
    : trace.isError
      ? `HTTP ${trace.status || "ERR"}`
      : trace.rerouted
        ? `改路 ×${trace.tries.length}`
        : `HTTP ${trace.status || 200}`

  const swapAnim = reduceMotion ? undefined : Motion.heroSpring()

  return (
    <HeroGlassCard fill={crispCardTint(stageState)} padding={15} spacing={12}>
      {/* Header Status Bar */}
      <HStack alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
        <HStack spacing={6} alignment="center">
          <LiveBeaconDot color={accentColor} active={isRunning || !isPinnedHistory} reduceMotion={reduceMotion} />
          <Text font={Type.caption} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
            {isPinnedHistory
              ? `轨迹回放 · ${formatClockHHMMSS(trace.time)}`
              : isRunning
                ? "LIVE · 实时路由执行中"
                : `最新轨迹 · ${formatClockHHMMSS(trace.time)}`}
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
              background={<Capsule fill={SystemTint.accent} opacity={0.14} />}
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
            background={<Capsule fill={accentColor} opacity={0.14} />}
          >
            {activeInFlightCount > 0 ? `${activeInFlightCount} 路并发 · 2s` : statusBadgeText}
          </Text>
        )}
      </HStack>

      {/* 3-Node Crisp Topology Graph */}
      <HStack
        alignment="center"
        spacing={4}
        padding={{ vertical: 2 }}
        frame={{ maxWidth: "infinity" }}
        animation={swapAnim ? { animation: swapAnim, value: trace.id } : undefined}
      >
        {/* Left Node: Agent */}
        <VStack
          alignment="center"
          spacing={5}
          padding={{ horizontal: 6, vertical: 9 }}
          frame={{ width: 92 }}
          background={
            <RoundedRectangle
              cornerRadius={Radius.inner}
              style="continuous"
              fill={SystemTint.badgeBg}
              stroke={{ shapeStyle: isRunning ? SystemTint.accent : SystemTint.hairline, strokeStyle: { lineWidth: isRunning ? 1.2 : 0.6 } }}
            />
          }
        >
          <ProviderIcon
            id={trace.agent}
            icon={trace.agentIcon || snapshot.iconMap[trace.agent]}
            name={trace.agent}
            size={30}
          />
          <Text font={Type.caption} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
            {trace.agent}
          </Text>
          <Text
            font={9.5}
            foregroundStyle="secondaryLabel"
            padding={{ horizontal: 5, vertical: 1.5 }}
            background={<Capsule fill={SystemTint.surface} />}
            lineLimit={1}
          >
            {shortModelName(trace.requestedModel)}
          </Text>
        </VStack>

        {/* Animated Beam 1 */}
        <LiveFlowBeam
          color={SystemTint.accent}
          active={isRunning}
          reduceMotion={reduceMotion}
          phaseOffset={0}
        />

        {/* Center Hub: Magpie */}
        <VStack alignment="center" spacing={3} frame={{ width: 64 }}>
          <LiveHubBadge
            color={accentColor}
            active={isRunning}
            rerouted={trace.rerouted}
            reduceMotion={reduceMotion}
          />
          <Text font={11} fontWeight="bold" foregroundStyle="label" lineLimit={1}>
            {trace.groupName || "Magpie"}
          </Text>
          <Text font={9.5} fontWeight="medium" foregroundStyle={accentColor} lineLimit={1}>
            {trace.groupRouting ? friendlyRoutingMode(trace.groupRouting) : trace.rerouted ? "自动改路" : "智能网关"}
          </Text>
        </VStack>

        {/* Animated Beam 2 */}
        <LiveFlowBeam
          color={accentColor}
          active={isRunning}
          reduceMotion={reduceMotion}
          phaseOffset={2}
        />

        {/* Right Node: Winning Upstream */}
        <VStack
          alignment="center"
          spacing={5}
          padding={{ horizontal: 6, vertical: 9 }}
          frame={{ width: 102 }}
          background={
            <RoundedRectangle
              cornerRadius={Radius.inner}
              style="continuous"
              fill={SystemTint.badgeBg}
              stroke={{ shapeStyle: accentColor, strokeStyle: { lineWidth: isRunning || trace.rerouted ? 1.3 : 0.8 } }}
            />
          }
        >
          <ProviderIcon
            id={resolvedUpstreamProviderId}
            icon={resolvedUpstreamIcon}
            name={winnerCandidate?.displayName || trace.provider || trace.servedModel}
            size={30}
          />
          <Text font={Type.caption} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
            {shortModelName(trace.servedModel)}
          </Text>
          <Text
            font={9.5}
            fontWeight="semibold"
            monospacedDigit={true}
            foregroundStyle={accentColor}
            padding={{ horizontal: 6, vertical: 1.5 }}
            background={<Capsule fill={accentColor} opacity={0.14} />}
            lineLimit={1}
          >
            {isRunning ? "流式输出…" : formatLatency(trace.ms)}
          </Text>
        </VStack>
      </HStack>

      {/* Telemetry Pill Strip */}
      <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
        {trace.tokens > 0 ? (
          <Text
            font={Type.micro}
            fontWeight="medium"
            monospacedDigit={true}
            foregroundStyle="secondaryLabel"
            padding={{ horizontal: 7, vertical: 3 }}
            background={<Capsule fill={SystemTint.badgeBg} />}
            lineLimit={1}
          >
            {`${formatTokensCompact(trace.tokens)} tok`}
          </Text>
        ) : null}
        {trace.costUsd > 0 ? (
          <Text
            font={Type.micro}
            fontWeight="medium"
            monospacedDigit={true}
            foregroundStyle="secondaryLabel"
            padding={{ horizontal: 7, vertical: 3 }}
            background={<Capsule fill={SystemTint.badgeBg} />}
            lineLimit={1}
          >
            {formatMoney(trace.costUsd, settings.currency, snapshot.fxRate)}
          </Text>
        ) : null}
        {trace.effort ? (
          <Text
            font={Type.micro}
            fontWeight="medium"
            foregroundStyle={SystemTint.accent}
            padding={{ horizontal: 7, vertical: 3 }}
            background={<Capsule fill={SystemTint.accent} opacity={0.12} />}
            lineLimit={1}
          >
            {`推理 ${trace.effort}`}
          </Text>
        ) : null}
        <Spacer />
        <Button
          buttonStyle="plain"
          matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: detailSource } : undefined}
          action={() => {
            hapticLight()
            props.onOpenTraceDetail(trace, detailSource)
          }}
        >
          <HStack spacing={3} alignment="center">
            <Text font={Type.micro} fontWeight="semibold" foregroundStyle={SystemTint.accent}>
              完整链路
            </Text>
            <Image systemName="chevron.right" font={9.5} foregroundStyle={SystemTint.accent} />
          </HStack>
        </Button>
      </HStack>

      {/* Decision Narrative */}
      <Text font={Type.caption} foregroundStyle="secondaryLabel" lineSpacing={2.5} lineLimit={3}>
        {narrative}
      </Text>
    </HeroGlassCard>
  )
}

/**
 * Native virtualized List Section rendering the Candidate Pool merged by Provider + Model.
 * Keeps scrolling locked at 120Hz and expands individual accounts with smooth spring disclosure.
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
          <Text>{`候选供应商池 (${groups.length} 组 · ${candidates.length} 路)`}</Text>
          <Spacer />
          <Text font={Type.micro} foregroundStyle="secondaryLabel">
            轻点展开同商账号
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
            ? "生成中…"
            : grp.status === "success" && grp.bestTry
              ? `${grp.bestTry.httpStatus || 200} · ${formatLatency(grp.bestTry.ms ?? 0)}`
              : grp.status === "failed" && grp.bestTry
                ? `${grp.bestTry.httpStatus || "失败"} · ${formatLatency(grp.bestTry.ms ?? 0)}`
                : grp.avgUsedPercent !== undefined
                  ? `${grp.items.length > 1 ? "均用" : "已用"} ${grp.avgUsedPercent}%`
                  : "候补"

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
              <HStack alignment="center" spacing={9} padding={{ vertical: 4 }} frame={{ maxWidth: "infinity" }}>
                <Circle
                  fill={isHighlighted ? tone : SystemTint.track}
                  frame={{ width: isHighlighted ? 8 : 6, height: isHighlighted ? 8 : 6 }}
                />
                <ProviderIcon
                  id={grp.providerId}
                  icon={snapshot.iconMap[grp.providerId]}
                  name={grp.displayName}
                  size={26}
                />
                <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                  <HStack spacing={5} alignment="center">
                    <Text
                      font={Type.subhead}
                      fontWeight={isHighlighted ? "bold" : "semibold"}
                      foregroundStyle={isHighlighted ? "label" : "secondaryLabel"}
                      lineLimit={1}
                    >
                      {grp.modelLabel}
                    </Text>
                    {grp.items.length > 1 ? (
                      <Text
                        font={9.5}
                        fontWeight="semibold"
                        foregroundStyle={isHighlighted ? tone : "secondaryLabel"}
                        padding={{ horizontal: 5, vertical: 1.5 }}
                        background={
                          <Capsule
                            fill={isHighlighted ? tone : SystemTint.badgeBg}
                            opacity={isHighlighted ? 0.14 : 1}
                          />
                        }
                        lineLimit={1}
                      >
                        {`${grp.items.length} 路`}
                      </Text>
                    ) : null}
                  </HStack>
                  <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                    {`${rankLabel} · ${grp.displayName}`}
                  </Text>
                </VStack>

                <Text
                  font={Type.micro}
                  fontWeight={isHighlighted ? "semibold" : "regular"}
                  monospacedDigit={true}
                  foregroundStyle={isHighlighted ? tone : "secondaryLabel"}
                  padding={{ horizontal: 7, vertical: 3 }}
                  background={
                    <Capsule
                      fill={isHighlighted ? tone : SystemTint.badgeBg}
                      opacity={isHighlighted ? 0.14 : 1}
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
            </Button>

            {open ? (
              <VStack
                alignment="leading"
                spacing={6}
                padding={{ top: 6, bottom: 4, leading: 36, trailing: 2 }}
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
                      ? "生成中…"
                      : item.status === "success"
                        ? `${item.httpStatus || 200} · ${formatLatency(item.ms ?? 0)}`
                        : item.status === "failed"
                          ? `${item.httpStatus || "失败"} · ${formatLatency(item.ms ?? 0)}`
                          : item.usedPercent !== undefined
                            ? `已用 ${item.usedPercent}%`
                            : "候补"

                  return (
                    <HStack key={item.key} alignment="center" spacing={8} frame={{ maxWidth: "infinity" }}>
                      <Text font={Type.micro} fontWeight="semibold" foregroundStyle="secondaryLabel" monospacedDigit={true} frame={{ width: 24 }}>
                        {`#${item.rank}`}
                      </Text>
                      <Text font={Type.caption} foregroundStyle={item.status === "standby" ? "secondaryLabel" : "label"} lineLimit={1} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                        {item.error ? item.error : item.usedPercent !== undefined ? `窗口已用 ${item.usedPercent}%` : item.displayName}
                      </Text>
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
              {showAllGroups ? "收起其余供应商" : `展开全部 ${groups.length} 组供应商（共 ${candidates.length} 路）`}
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
