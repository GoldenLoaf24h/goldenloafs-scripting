import {
  Button,
  Capsule,
  Circle,
  HStack,
  Image,
  RoundedRectangle,
  Spacer,
  Text,
  VStack,
  ZStack,
  useEffect,
  useState,
  type Color,
  type DynamicShapeStyle,
  type VirtualNode,
} from "scripting"
import { formatCount, formatTokensCompact, spacedChartLabels } from "../utils/format"
import { isReducedMotion, Motion, scheduleReveal } from "../utils/motion"
import type { HeatmapSummary, SpectrumSegment } from "../utils/scoring"
import { quotaHealthToneLabel, Radius, remainingQuotaColor, SystemTint, Type } from "../utils/theme"

export function StatusDot(props: { color: DynamicShapeStyle; size?: number }) {
  const size = props.size ?? 7
  return <Circle fill={props.color} frame={{ width: size, height: size }} accessibilityHidden={true} />
}

export function StatusPill(props: {
  label: string
  color: DynamicShapeStyle
  background?: DynamicShapeStyle
  icon?: string
  fontSize?: number
}) {
  const fontSize = props.fontSize ?? Type.micro
  return (
    <HStack
      spacing={4}
      alignment="center"
      padding={{ horizontal: 8, vertical: 3.5 }}
      background={<Capsule fill={props.background ?? SystemTint.badgeBg} />}
      fixedSize={{ horizontal: true, vertical: false }}
    >
      {props.icon ? (
        <Image systemName={props.icon} font={Math.max(9.5, fontSize - 1)} foregroundStyle={props.color} />
      ) : (
        <Circle fill={props.color} frame={{ width: 5, height: 5 }} />
      )}
      <Text font={fontSize} fontWeight="semibold" foregroundStyle={props.color} monospacedDigit={true} lineLimit={1}>
        {props.label}
      </Text>
    </HStack>
  )
}

export function QuotaHealthPill(props: { remainingPercent: number; isExhausted: boolean }) {
  const label = quotaHealthToneLabel(props.remainingPercent, props.isExhausted)
  const color = remainingQuotaColor(props.remainingPercent, props.isExhausted)
  const icon = props.isExhausted
    ? "xmark.octagon.fill"
    : props.remainingPercent <= 40
      ? "exclamationmark.triangle.fill"
      : "checkmark.circle.fill"
  return <StatusPill label={label} color={color} icon={icon} />
}

/**
 * Animated circular progress ring with batched wave-scheduled 0 -> target sweep.
 */
export function ProgressRing(props: {
  fraction: number
  size?: number
  lineWidth?: number
  color: DynamicShapeStyle
  trackColor?: DynamicShapeStyle
  animated?: boolean
  delayMs?: number
  glow?: boolean
  children?: VirtualNode
}) {
  const size = props.size ?? 54
  const lineWidth = props.lineWidth ?? 5
  const target = Math.min(1, Math.max(0, Number.isFinite(props.fraction) ? props.fraction : 0))
  const shouldAnimate = props.animated !== false && !isReducedMotion()
  const [revealed, setRevealed] = useState(!shouldAnimate)

  useEffect(() => {
    if (revealed) return
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    return scheduleReveal(props.delayMs ?? 0, () => setRevealed(true))
  }, [revealed, shouldAnimate, props.delayMs])

  const displayed = revealed ? target : 0
  const anim = shouldAnimate ? Motion.chartGrow() : undefined

  return (
    <ZStack alignment="center" frame={{ width: size, height: size }}>
      {props.glow && displayed > 0.02 ? (
        <Circle
          fill={props.color}
          opacity={0.10}
          scaleEffect={revealed ? 1.08 : 0.72}
          animation={anim ? { animation: anim, value: revealed } : undefined}
        />
      ) : null}
      <Circle
        stroke={{
          shapeStyle: props.trackColor ?? SystemTint.track,
          strokeStyle: { lineWidth, lineCap: "round" },
        }}
        frame={{ width: size, height: size }}
      />
      <Circle
        trim={{ from: 0, to: Math.max(0.001, displayed) }}
        stroke={{
          shapeStyle: props.color,
          strokeStyle: { lineWidth, lineCap: "round" },
        }}
        opacity={displayed > 0.002 ? 1 : 0}
        rotationEffect={-90}
        frame={{ width: size, height: size }}
        animation={anim ? { animation: anim, value: displayed } : undefined}
      />
      {props.children}
    </ZStack>
  )
}

/**
 * GPU-composited capsule progress bar with batched wave-scheduled 0 -> target spring growth.
 */
export function QuotaProgressBar(props: {
  fraction: number
  remainingPercent?: number | null
  isExhausted?: boolean
  tint?: Color
  height?: number
  animated?: boolean
  delayMs?: number
}) {
  const target = Number.isFinite(props.fraction) ? Math.min(1, Math.max(0, props.fraction)) : 0
  const tint = props.tint ?? remainingQuotaColor(props.remainingPercent ?? target * 100, props.isExhausted)
  const height = props.height ?? 5.5
  const shouldAnimate = props.animated !== false && !isReducedMotion()
  const [revealed, setRevealed] = useState(!shouldAnimate)

  useEffect(() => {
    if (revealed) return
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    return scheduleReveal(props.delayMs ?? 0, () => setRevealed(true))
  }, [revealed, shouldAnimate, props.delayMs])

  const displayed = revealed ? target : 0
  const anim = shouldAnimate ? Motion.chartGrow() : undefined

  return (
    <ZStack alignment="leading" frame={{ maxWidth: "infinity", height }}>
      <Capsule fill={SystemTint.track} frame={{ maxWidth: "infinity", height }} />
      <Capsule
        fill={tint}
        frame={{ maxWidth: "infinity", height }}
        scaleEffect={{ x: Math.max(0.001, displayed), y: 1, anchor: "leading" }}
        opacity={displayed > 0.002 ? 1 : 0}
        animation={anim ? { animation: anim, value: displayed } : undefined}
      />
    </ZStack>
  )
}

/**
 * Staggered zero-to-target vertical bar column for radar / histograms.
 */
export function AnimatedBarColumn(props: {
  fraction: number
  color: Color
  width?: number
  height: number
  cornerRadius?: number
  delayMs?: number
}) {
  const target = Math.min(1, Math.max(0.05, Number.isFinite(props.fraction) ? props.fraction : 0.05))
  const shouldAnimate = !isReducedMotion()
  const [revealed, setRevealed] = useState(!shouldAnimate)

  useEffect(() => {
    if (revealed) return
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    return scheduleReveal(props.delayMs ?? 0, () => setRevealed(true))
  }, [revealed, shouldAnimate, props.delayMs])

  const displayed = revealed ? target : 0.02
  const anim = shouldAnimate ? Motion.chartGrow() : undefined

  return (
    <RoundedRectangle
      cornerRadius={props.cornerRadius ?? 6}
      style="continuous"
      fill={props.color}
      frame={{ width: props.width ?? 24, height: props.height }}
      scaleEffect={{ x: 1, y: displayed, anchor: "bottom" }}
      opacity={revealed ? 1 : 0.25}
      animation={anim ? { animation: anim, value: displayed } : undefined}
    />
  )
}

/**
 * Zero-to-target baseline spring reveal wrapper for native Chart components.
 */
export function AnimatedChartReveal(props: {
  children?: VirtualNode
  delayMs?: number
}) {
  const shouldAnimate = !isReducedMotion()
  const [revealed, setRevealed] = useState(!shouldAnimate)

  useEffect(() => {
    if (revealed) return
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    return scheduleReveal(props.delayMs ?? 24, () => setRevealed(true))
  }, [revealed, shouldAnimate, props.delayMs])

  const anim = shouldAnimate ? Motion.chartGrow() : undefined

  return (
    <VStack
      spacing={0}
      scaleEffect={{ x: 1, y: revealed ? 1 : 0.08, anchor: "bottom" }}
      opacity={revealed ? 1 : 0.01}
      animation={anim ? { animation: anim, value: revealed } : undefined}
    >
      {props.children}
    </VStack>
  )
}

/**
 * Animated multi-segment Token Composition Spectrum Bar (Cache / Input / Reasoning / Output).
 */
export function AnimatedSpectrumBar(props: { segments: SpectrumSegment[]; height?: number }) {
  const { segments } = props
  const height = props.height ?? 10
  const shouldAnimate = !isReducedMotion()
  const [revealed, setRevealed] = useState(!shouldAnimate)

  useEffect(() => {
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    return scheduleReveal(40, () => setRevealed(true))
  }, [shouldAnimate])

  if (segments.length === 0) return null
  const anim = shouldAnimate ? Motion.chartGrow() : undefined

  return (
    <VStack alignment="leading" spacing={9} frame={{ maxWidth: "infinity" }}>
      <HStack
        spacing={2.5}
        frame={{ maxWidth: "infinity", height }}
        scaleEffect={{ x: revealed ? 1 : 0.04, y: 1, anchor: "leading" }}
        opacity={revealed ? 1 : 0.2}
        animation={anim ? { animation: anim, value: revealed } : undefined}
      >
        {segments.map((seg) => (
          <Capsule
            key={seg.key}
            fill={seg.color}
            frame={{ maxWidth: "infinity", height }}
            layoutPriority={Math.round(seg.fraction * 100)}
          />
        ))}
      </HStack>

      <HStack spacing={10} alignment="center" frame={{ maxWidth: "infinity" }}>
        {segments.map((seg) => (
          <VStack key={seg.key} alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
            <HStack spacing={4} alignment="center">
              <Circle fill={seg.color} frame={{ width: 6, height: 6 }} />
              <Text font={10} foregroundStyle="secondaryLabel" lineLimit={1}>
                {seg.label}
              </Text>
            </HStack>
            <Text font={Type.caption} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} lineLimit={1}>
              {`${Math.round(seg.fraction * 100)}%`}
            </Text>
            <Text font={9.5} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
              {formatTokensCompact(seg.tokens)}
            </Text>
          </VStack>
        ))}
      </HStack>
    </VStack>
  )
}

/**
 * 28-day GitHub-style Activity Heatmap Matrix built from /api/heatmap telemetry.
 */
export function ActivityHeatmapGrid(props: { summary: HeatmapSummary }) {
  const { summary } = props
  const shouldAnimate = !isReducedMotion()
  const [revealed, setRevealed] = useState(!shouldAnimate)

  useEffect(() => {
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    return scheduleReveal(80, () => setRevealed(true))
  }, [shouldAnimate])

  if (summary.weeks.length === 0) return null
  const anim = shouldAnimate ? Motion.chartGrow() : undefined

  const levelOpacity = (level: 0 | 1 | 2 | 3 | 4) =>
    level === 0 ? 0.08 : level === 1 ? 0.28 : level === 2 ? 0.52 : level === 3 ? 0.76 : 1.0

  return (
    <VStack alignment="leading" spacing={9} frame={{ maxWidth: "infinity" }}>
      <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
        <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true}>
          {`近 28 天活跃 ${summary.activeDays} 天 · 累计 ${formatCount(summary.totalCalls)} 次`}
        </Text>
        <Spacer />
        {summary.peakDay && summary.peakDay.calls > 0 ? (
          <Text font={Type.micro} fontWeight="semibold" foregroundStyle={SystemTint.good} monospacedDigit={true}>
            {`峰值 ${summary.peakDay.calls}`}
          </Text>
        ) : null}
      </HStack>

      <VStack
        spacing={5}
        frame={{ maxWidth: "infinity" }}
        scaleEffect={{ x: 1, y: revealed ? 1 : 0.65, anchor: "bottom" }}
        opacity={revealed ? 1 : 0.1}
        animation={anim ? { animation: anim, value: revealed } : undefined}
      >
        {summary.weeks.map((week, wIdx) => (
          <HStack key={wIdx} spacing={5} frame={{ maxWidth: "infinity" }}>
            {week.map((cell, cIdx) => (
              <RoundedRectangle
                key={`${wIdx}:${cIdx}:${cell.date}`}
                cornerRadius={4}
                style="continuous"
                fill={cell.level === 0 ? "systemGray" : SystemTint.good}
                opacity={levelOpacity(cell.level)}
                frame={{ maxWidth: "infinity", height: 18 }}
              />
            ))}
          </HStack>
        ))}
      </VStack>

      <HStack spacing={4} alignment="center" frame={{ maxWidth: "infinity" }}>
        <Spacer />
        <Text font={9.5} foregroundStyle="secondaryLabel">低</Text>
        {([0, 1, 2, 3, 4] as const).map((lvl) => (
          <RoundedRectangle
            key={lvl}
            cornerRadius={2.5}
            style="continuous"
            fill={lvl === 0 ? "systemGray" : SystemTint.good}
            opacity={levelOpacity(lvl)}
            frame={{ width: 10, height: 10 }}
          />
        ))}
        <Text font={9.5} foregroundStyle="secondaryLabel">高</Text>
      </HStack>
    </VStack>
  )
}

export function StatTile(props: {
  label: string
  value: string
  detail?: string
  color: DynamicShapeStyle
  icon?: string
}) {
  const roll = Motion.metricRoll()
  return (
    <VStack
      alignment="leading"
      spacing={4}
      padding={{ horizontal: 12, vertical: 10 }}
      frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}
      background={<RoundedRectangle cornerRadius={Radius.inner} style="continuous" fill={SystemTint.surface} />}
    >
      <HStack spacing={5} alignment="center">
        {props.icon ? (
          <Image systemName={props.icon} font={11} foregroundStyle={props.color} />
        ) : (
          <Circle fill={props.color} frame={{ width: 6, height: 6 }} />
        )}
        <Text font={Type.caption} fontWeight="medium" foregroundStyle="secondaryLabel" lineLimit={1}>
          {props.label}
        </Text>
      </HStack>
      <Text
        font={Type.stat}
        fontWeight="semibold"
        fontDesign="rounded"
        foregroundStyle="label"
        monospacedDigit={true}
        minScaleFactor={0.8}
        lineLimit={1}
        contentTransition={roll ? "numericText" : undefined}
        animation={roll ? { animation: roll, value: props.value } : undefined}
      >
        {props.value}
      </Text>
      {props.detail ? (
        <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {props.detail}
        </Text>
      ) : null}
    </VStack>
  )
}

export function ChartDates({ labels }: { labels: string[] }) {
  const ticks = spacedChartLabels(labels)
  return (
    <HStack spacing={4} padding={{ leading: 24, trailing: 4 }}>
      {ticks.flatMap((label, index) => [
        index > 0 ? <Spacer key={`sp:${index}`} /> : null,
        <Text
          key={`lbl:${index}:${label}`}
          font="caption2"
          foregroundStyle="secondaryLabel"
          lineLimit={1}
          monospacedDigit={true}
          minScaleFactor={0.8}
        >
          {label}
        </Text>,
      ])}
    </HStack>
  )
}

export function QuietEmptyState(props: {
  systemImage: string
  title: string
  message: string
  action?: VirtualNode
}) {
  return (
    <VStack
      alignment="center"
      spacing={10}
      padding={{ horizontal: 20, vertical: 28 }}
      frame={{ maxWidth: "infinity" }}
    >
      <Image systemName={props.systemImage} font={30} foregroundStyle="secondaryLabel" />
      <Text font={Type.section} fontWeight="semibold" foregroundStyle="label" multilineTextAlignment="center">
        {props.title}
      </Text>
      <Text
        font={Type.subhead}
        foregroundStyle="secondaryLabel"
        multilineTextAlignment="center"
        lineSpacing={3}
        lineLimit={4}
      >
        {props.message}
      </Text>
      {props.action}
    </VStack>
  )
}

export function InlineBanner(props: {
  icon: string
  title: string
  message: string
  tone: "accent" | "amber" | "coral" | "sage"
  actionLabel?: string
  onAction?: () => void
}) {
  const color =
    props.tone === "amber"
      ? SystemTint.warn
      : props.tone === "coral"
        ? SystemTint.danger
        : props.tone === "sage"
          ? SystemTint.good
          : SystemTint.accent
  return (
    <HStack
      alignment="center"
      spacing={10}
      padding={{ horizontal: 12, vertical: 10 }}
      background={<RoundedRectangle cornerRadius={Radius.inner} style="continuous" fill={SystemTint.badgeBg} />}
      frame={{ maxWidth: "infinity" }}
      transition={Motion.bannerTransition()}
    >
      <Image systemName={props.icon} font={16} foregroundStyle={color} />
      <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", alignment: "leading" }}>
        <Text font={Type.subhead} fontWeight="semibold" foregroundStyle={color} lineLimit={1}>
          {props.title}
        </Text>
        <Text font={Type.caption} foregroundStyle="secondaryLabel" lineSpacing={2} lineLimit={2}>
          {props.message}
        </Text>
      </VStack>
      {props.actionLabel && props.onAction ? (
        <Button buttonStyle="plain" action={props.onAction} fixedSize={{ horizontal: true, vertical: false }} layoutPriority={1}>
          <Text font={Type.caption} fontWeight="semibold" foregroundStyle={color} padding={{ horizontal: 6, vertical: 4 }}>
            {props.actionLabel}
          </Text>
        </Button>
      ) : null}
    </HStack>
  )
}

/**
 * Breathing skeleton placeholder during cold start so initial load feels fluid and native.
 */
export function DashboardSkeletonView() {
  const [pulse, setPulse] = useState(false)
  const shouldAnimate = !isReducedMotion()

  useEffect(() => {
    if (!shouldAnimate) return
    setPulse(true)
    const timer = setInterval(() => setPulse((p) => !p), 950)
    return () => clearInterval(timer)
  }, [shouldAnimate])

  const opacity = shouldAnimate ? (pulse ? 0.45 : 0.85) : 0.65
  const anim = shouldAnimate ? Motion.energyPulse() : undefined
  const blockStyle = {
    fill: SystemTint.badgeBg,
    opacity,
    animation: anim ? { animation: anim, value: pulse } : undefined,
  }

  return (
    <VStack spacing={12} padding={{ vertical: 4 }} frame={{ maxWidth: "infinity" }}>
      <VStack
        alignment="leading"
        spacing={10}
        padding={16}
        frame={{ maxWidth: "infinity", alignment: "leading" }}
        background={<RoundedRectangle cornerRadius={Radius.card} style="continuous" fill={SystemTint.surface} />}
      >
        <HStack spacing={8} frame={{ maxWidth: "infinity" }}>
          <Capsule {...blockStyle} frame={{ width: 82, height: 14 }} />
          <Spacer />
          <Capsule {...blockStyle} frame={{ width: 64, height: 14 }} />
        </HStack>
        <RoundedRectangle cornerRadius={8} style="continuous" {...blockStyle} frame={{ width: 140, height: 34 }} />
        <Capsule {...blockStyle} frame={{ width: 190, height: 16 }} />
      </VStack>

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        {[0, 1].map((idx) => (
          <VStack
            key={idx}
            alignment="leading"
            spacing={8}
            padding={14}
            frame={{ maxWidth: "infinity", alignment: "leading" }}
            background={<RoundedRectangle cornerRadius={Radius.card} style="continuous" fill={SystemTint.surface} />}
          >
            <Capsule {...blockStyle} frame={{ width: 68, height: 12 }} />
            <RoundedRectangle cornerRadius={6} style="continuous" {...blockStyle} frame={{ width: 78, height: 22 }} />
            <Capsule {...blockStyle} frame={{ width: 92, height: 10 }} />
          </VStack>
        ))}
      </HStack>

      <HStack spacing={10} frame={{ maxWidth: "infinity" }}>
        {[0, 1].map((idx) => (
          <VStack
            key={idx}
            alignment="leading"
            spacing={8}
            padding={14}
            frame={{ maxWidth: "infinity", alignment: "leading" }}
            background={<RoundedRectangle cornerRadius={Radius.card} style="continuous" fill={SystemTint.surface} />}
          >
            <Capsule {...blockStyle} frame={{ width: 68, height: 12 }} />
            <RoundedRectangle cornerRadius={6} style="continuous" {...blockStyle} frame={{ width: 78, height: 22 }} />
            <Capsule {...blockStyle} frame={{ width: 92, height: 10 }} />
          </VStack>
        ))}
      </HStack>
    </VStack>
  )
}

/**
 * Zero-bridge-overhead pure SwiftUI micro sparkline bars for Hero Cockpit.
 * Replaces heavy SwiftUI Charts in Overview Hero for 10x faster mount & silky 120Hz wave growth.
 */
export function HeroSparkBars(props: {
  values: number[]
  positive?: boolean
  width?: number
  height?: number
}) {
  const width = props.width ?? 102
  const height = props.height ?? 46
  const shouldAnimate = !isReducedMotion()
  const [revealed, setRevealed] = useState(!shouldAnimate)

  useEffect(() => {
    if (revealed) return
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    return scheduleReveal(16, () => setRevealed(true))
  }, [revealed, shouldAnimate])

  const slice = props.values.slice(-12)
  const padded = slice.length < 12 ? [...Array.from({ length: 12 - slice.length }, () => 0), ...slice] : slice
  const maxVal = Math.max(1, ...padded)
  const peakColor = props.positive ? SystemTint.good : SystemTint.accent
  const anim = shouldAnimate ? Motion.chartGrow() : undefined

  return (
    <HStack alignment="bottom" spacing={3} frame={{ width, height }}>
      {padded.map((val, idx) => {
        const ratio = val / maxVal
        const targetH = val <= 0 ? 4 : Math.max(7, Math.round(ratio * height))
        const isPeak = val > 0 && ratio >= 0.7
        const isActive = val > 0
        return (
          <RoundedRectangle
            key={idx}
            cornerRadius={2.5}
            style="continuous"
            fill={isPeak ? peakColor : isActive ? SystemTint.accent : SystemTint.track}
            opacity={isPeak ? 1 : isActive ? 0.52 : 0.36}
            frame={{ maxWidth: "infinity", height: targetH }}
            scaleEffect={{ x: 1, y: revealed ? 1 : 0.08, anchor: "bottom" }}
            animation={anim ? { animation: anim, value: revealed ? targetH : 0 } : undefined}
          />
        )
      })}
    </HStack>
  )
}
