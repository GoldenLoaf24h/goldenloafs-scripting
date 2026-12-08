import {
  Rectangle,
  RoundedRectangle,
  VStack,
  ZStack,
  type DynamicShapeStyle,
  type VirtualNode,
} from "scripting"
import { isIOS26OrLater, Radius, Space, SystemTint } from "../utils/theme"

export function insetListRowProps() {
  return {
    listRowInsets: 0,
    listRowSeparator: "hidden",
    listRowBackground: <Rectangle fill="clear" />,
  } as const
}

export function HeroGlassCard(props: {
  children?: VirtualNode
  fill: DynamicShapeStyle
  radius?: number
  padding?: number
  spacing?: number
  alignment?: "leading" | "center" | "trailing"
}) {
  const radius = props.radius ?? Radius.hero
  const hasGlass = isIOS26OrLater()
  const shape = { type: "rect", cornerRadius: radius, style: "continuous" } as const

  return (
    <VStack
      alignment={props.alignment ?? "leading"}
      spacing={props.spacing ?? 12}
      padding={props.padding ?? Space.heroPad}
      frame={{ maxWidth: "infinity", alignment: props.alignment ?? "leading" }}
      background={
        <ZStack allowsHitTesting={false} accessibilityHidden={true}>
          {hasGlass ? null : (
            <RoundedRectangle cornerRadius={radius} style="continuous" fill={SystemTint.surface} />
          )}
          <RoundedRectangle
            cornerRadius={radius}
            style="continuous"
            fill={props.fill}
            opacity={hasGlass ? 0.56 : 1}
          />
        </ZStack>
      }
      glassEffect={hasGlass ? shape : undefined}
    >
      {props.children}
    </VStack>
  )
}

export function SurfaceCard(props: {
  children?: VirtualNode
  fill?: DynamicShapeStyle
  radius?: number
  padding?: number | { top?: number; leading?: number; bottom?: number; trailing?: number; horizontal?: number; vertical?: number }
  spacing?: number
  alignment?: "leading" | "center" | "trailing"
}) {
  const radius = props.radius ?? Radius.card
  const fill = props.fill ?? SystemTint.surface
  return (
    <VStack
      alignment={props.alignment ?? "leading"}
      spacing={props.spacing ?? Space.rowGap}
      padding={props.padding ?? Space.cardPad}
      frame={{ maxWidth: "infinity", alignment: props.alignment ?? "leading" }}
      background={
        <RoundedRectangle cornerRadius={radius} style="continuous" fill={fill} />
      }
    >
      {props.children}
    </VStack>
  )
}

export function Hairline(props: { vertical?: boolean; height?: number }) {
  return (
    <Rectangle
      fill={SystemTint.hairline}
      frame={
        props.vertical
          ? typeof props.height === "number"
            ? { width: 0.5, height: props.height }
            : { width: 0.5, maxHeight: "infinity" }
          : { height: 0.5, maxWidth: "infinity" }
      }
    />
  )
}
