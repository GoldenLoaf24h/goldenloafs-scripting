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
import { spacedChartLabels } from "../utils/format"
import { isReducedMotion, Motion } from "../utils/motion"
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
 * Animated circular progress ring with silky 0 -> target sweep on initial mount.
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
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    const id = setTimeout(() => setRevealed(true), 36 + (props.delayMs ?? 0))
    return () => clearTimeout(id)
  }, [shouldAnimate, props.delayMs])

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
 * GPU-composited capsule progress bar that smoothly grows from 0 -> target on mount
 * with spring physics and optional stagger delay.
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
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    const id = setTimeout(() => setRevealed(true), 32 + (props.delayMs ?? 0))
    return () => clearTimeout(id)
  }, [shouldAnimate, props.delayMs])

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
 * Staggered zero-to-target vertical bar column for radar / bar histograms.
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
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    const id = setTimeout(() => setRevealed(true), 40 + (props.delayMs ?? 0))
    return () => clearTimeout(id)
  }, [shouldAnimate, props.delayMs])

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
    if (!shouldAnimate) {
      setRevealed(true)
      return
    }
    const id = setTimeout(() => setRevealed(true), 48 + (props.delayMs ?? 0))
    return () => clearTimeout(id)
  }, [shouldAnimate, props.delayMs])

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
