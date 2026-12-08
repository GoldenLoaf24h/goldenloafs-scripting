import {
  Button,
  Capsule,
  Circle,
  HStack,
  Image,
  ProgressView,
  RoundedRectangle,
  Spacer,
  Text,
  VStack,
  ZStack,
  type Color,
  type DynamicShapeStyle,
  type VirtualNode,
} from "scripting"
import { spacedChartLabels } from "../utils/format"
import { Motion } from "../utils/motion"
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

export function ProgressRing(props: {
  fraction: number
  size?: number
  lineWidth?: number
  color: DynamicShapeStyle
  trackColor?: DynamicShapeStyle
  animated?: boolean
  children?: VirtualNode
}) {
  const size = props.size ?? 54
  const lineWidth = props.lineWidth ?? 5
  const fraction = Math.min(1, Math.max(0, Number.isFinite(props.fraction) ? props.fraction : 0))
  const anim = props.animated === false ? undefined : Motion.fluidProgress()
  return (
    <ZStack
      alignment="center"
      frame={{ width: size, height: size }}
      animation={anim ? { animation: anim, value: fraction } : undefined}
    >
      <Circle
        stroke={{
          shapeStyle: props.trackColor ?? SystemTint.track,
          strokeStyle: { lineWidth, lineCap: "round" },
        }}
        frame={{ width: size, height: size }}
      />
      {fraction > 0.002 ? (
        <Circle
          trim={{ from: 0, to: fraction }}
          stroke={{
            shapeStyle: props.color,
            strokeStyle: { lineWidth, lineCap: "round" },
          }}
          rotationEffect={-90}
          frame={{ width: size, height: size }}
        />
      ) : null}
      {props.children}
    </ZStack>
  )
}

export function QuotaProgressBar(props: {
  fraction: number
  remainingPercent?: number | null
  isExhausted?: boolean
  tint?: Color
  animated?: boolean
}) {
  const safe = Number.isFinite(props.fraction) ? Math.min(1, Math.max(0, props.fraction)) : 0
  const tint = props.tint ?? remainingQuotaColor(props.remainingPercent ?? safe * 100, props.isExhausted)
  const anim = props.animated === false ? undefined : Motion.fluidProgress()
  return (
    <ProgressView
      value={safe}
      total={1}
      progressViewStyle="linear"
      tint={tint}
      animation={anim ? { animation: anim, value: safe } : undefined}
    />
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
