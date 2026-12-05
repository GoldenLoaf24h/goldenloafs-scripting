import {
  Capsule,
  Circle,
  HStack,
  Image,
  RoundedRectangle,
  Text,
  useEffect,
  useState,
  ZStack,
  type DynamicShapeStyle,
} from "scripting"
import { getTheme, quotaHealthToneLabel, Type } from "../utils/theme"
import type { PaletteId } from "../models/types"

export function StatusDot(props: {
  color: DynamicShapeStyle
  size?: number
  breathing?: boolean
}) {
  const size = props.size ?? 8
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!props.breathing) {
      setExpanded(false)
      return
    }
    setExpanded(true)
  }, [props.breathing])

  const pulseAnim =
    props.breathing && typeof Animation !== "undefined"
      ? Animation.smooth({ duration: 1.55 }).repeatForever(true)
      : undefined

  return (
    <ZStack alignment="center" frame={{ width: size + 6, height: size + 6 }}>
      {props.breathing ? (
        <Circle
          fill={props.color}
          frame={{ width: size + 6, height: size + 6 }}
          opacity={expanded ? 0.08 : 0.28}
          scaleEffect={expanded ? 1.15 : 0.72}
          animation={pulseAnim ? { animation: pulseAnim, value: expanded } : undefined}
        />
      ) : null}
      <Circle fill={props.color} frame={{ width: size, height: size }} />
    </ZStack>
  )
}

export function StatusPill(props: {
  label: string
  color: DynamicShapeStyle
  background: DynamicShapeStyle
  icon?: string
  paletteId?: PaletteId
  fontSize?: number
}) {
  const fontSize = props.fontSize ?? Type.micro
  return (
    <HStack
      spacing={4.5}
      alignment="center"
      padding={{ horizontal: 9, vertical: 4 }}
      background={<Capsule fill={props.background} />}
      fixedSize={{ horizontal: true, vertical: false }}
    >
      {props.icon ? (
        <Image
          systemName={props.icon}
          font={Math.max(10, fontSize - 0.5)}
          foregroundStyle={props.color}
        />
      ) : (
        <Circle fill={props.color} frame={{ width: 5, height: 5 }} />
      )}
      <Text
        font={fontSize}
        fontWeight="semibold"
        foregroundStyle={props.color}
        monospacedDigit={true}
        lineLimit={1}
      >
        {props.label}
      </Text>
    </HStack>
  )
}

export function QuotaHealthPill(props: {
  remainingPercent: number
  isExhausted: boolean
  paletteId?: PaletteId
}) {
  const theme = getTheme(props.paletteId)
  const label = quotaHealthToneLabel(props.remainingPercent, props.isExhausted)
  const color =
    props.isExhausted || props.remainingPercent <= 0
      ? theme.inkMuted
      : props.remainingPercent <= 15
      ? theme.coral
      : props.remainingPercent <= 38
      ? theme.amber
      : props.remainingPercent <= 68
      ? theme.accent
      : theme.sage
  const bg =
    props.isExhausted || props.remainingPercent <= 0
      ? theme.track
      : props.remainingPercent <= 15
      ? theme.coralSoft
      : props.remainingPercent <= 38
      ? theme.amberSoft
      : props.remainingPercent <= 68
      ? theme.accentSoft
      : theme.sageSoft
  return <StatusPill label={label} color={color} background={bg} />
}

export function KeyboardCap(props: { label: string; paletteId?: PaletteId }) {
  const theme = getTheme(props.paletteId)
  return (
    <Text
      font={Type.micro}
      fontWeight="semibold"
      foregroundStyle={theme.inkSecondary}
      padding={{ horizontal: 7, vertical: 3 }}
      background={<RoundedRectangle cornerRadius={6} style="continuous" fill={theme.track} />}
    >
      {props.label}
    </Text>
  )
}
