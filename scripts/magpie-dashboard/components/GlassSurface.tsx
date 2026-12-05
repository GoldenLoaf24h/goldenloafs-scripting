import {
  Rectangle,
  RoundedRectangle,
  VStack,
  ZStack,
  type DynamicShapeStyle,
  type VirtualNode,
} from "scripting"
import { getTheme, isIOS26OrLater, Radius, Space } from "../utils/theme"
import type { PaletteId } from "../models/types"

export interface GlassSurfaceOptions {
  radius?: number
  padding?:
    | number
    | { top?: number; leading?: number; bottom?: number; trailing?: number; horizontal?: number; vertical?: number }
  paletteId?: PaletteId
  tint?: DynamicShapeStyle | "surface" | "elevated" | "accentSoft" | "sageSoft" | "amberSoft" | "coralSoft"
  glass?: boolean
  children?: VirtualNode
}

function resolveTint(
  tint: GlassSurfaceOptions["tint"],
  paletteId?: PaletteId
): DynamicShapeStyle {
  const theme = getTheme(paletteId)
  if (!tint) return theme.surface
  if (typeof tint === "string") {
    switch (tint) {
      case "elevated":
        return theme.surfaceElevated
      case "accentSoft":
        return theme.accentSoft
      case "sageSoft":
        return theme.sageSoft
      case "amberSoft":
        return theme.amberSoft
      case "coralSoft":
        return theme.coralSoft
      default:
        return theme.surface
    }
  }
  return tint
}

/**
 * 统一液态玻璃卡片容器：
 * - iOS 26+ 启用原生 Liquid Glass + 克制矿物微润染色 + 0.5pt 发丝描边
 * - 旧系统自动降级为高质感柔雾分组表面 + 同心圆角
 */
export function GlassCard(props: {
  key?: string
  children?: VirtualNode
  radius?: number
  padding?:
    | number
    | { top?: number; leading?: number; bottom?: number; trailing?: number; horizontal?: number; vertical?: number }
  paletteId?: PaletteId
  tint?: GlassSurfaceOptions["tint"]
  glass?: boolean
  alignment?: "leading" | "center" | "trailing"
  spacing?: number
}) {
  const radius = props.radius ?? Radius.card
  const theme = getTheme(props.paletteId)
  const useGlass = props.glass !== false && isIOS26OrLater()
  const tint = resolveTint(props.tint, props.paletteId)
  const padding = props.padding ?? Space.cardPad
  const spacing = props.spacing ?? 12
  const shape = { type: "rect", cornerRadius: radius, style: "continuous" } as const

  return (
    <VStack
      alignment={props.alignment ?? "leading"}
      spacing={spacing}
      padding={padding}
      frame={{ maxWidth: "infinity" }}
      background={
        <ZStack allowsHitTesting={false} accessibilityHidden={true}>
          <RoundedRectangle
            cornerRadius={radius}
            style="continuous"
            fill={useGlass ? theme.glassTint : theme.surface}
          />
          <RoundedRectangle
            cornerRadius={radius}
            style="continuous"
            fill={tint}
            opacity={useGlass ? 0.30 : 0.86}
          />
          <RoundedRectangle
            cornerRadius={radius}
            style="continuous"
            stroke={{ shapeStyle: theme.hairline, strokeStyle: { lineWidth: 0.6 } }}
          />
        </ZStack>
      }
      glassEffect={useGlass ? shape : undefined}
    >
      {props.children}
    </VStack>
  )
}

export function Hairline(props: { paletteId?: PaletteId; vertical?: boolean; height?: number }) {
  const theme = getTheme(props.paletteId)
  return (
    <Rectangle
      fill={theme.hairline}
      frame={
        props.vertical
          ? typeof props.height === "number"
            ? { width: 0.6, height: props.height }
            : { width: 0.6, maxHeight: "infinity" }
          : { height: 0.6, maxWidth: "infinity" }
      }
    />
  )
}
