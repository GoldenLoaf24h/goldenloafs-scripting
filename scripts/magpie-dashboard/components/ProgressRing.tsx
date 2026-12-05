import { Circle, ZStack, type DynamicShapeStyle, type VirtualNode } from "scripting"
import { Motion } from "../utils/motion"

export function ProgressRing(props: {
  fraction: number
  size?: number
  lineWidth?: number
  color: DynamicShapeStyle
  trackColor: DynamicShapeStyle
  children?: VirtualNode
  animation?: Animation
  animated?: boolean
}) {
  const size = props.size ?? 120
  const lineWidth = props.lineWidth ?? 9
  const raw = Number.isFinite(props.fraction) ? props.fraction : 0
  const fraction = Math.min(1, Math.max(0, raw))
  const anim = props.animated === false ? undefined : props.animation ?? Motion.fluidProgress()

  return (
    <ZStack
      alignment="center"
      frame={{ width: size, height: size }}
      animation={anim ? { animation: anim, value: fraction } : undefined}
    >
      <Circle
        stroke={{
          shapeStyle: props.trackColor,
          strokeStyle: { lineWidth, lineCap: "round" },
        }}
        frame={{ width: size, height: size }}
      />
      {fraction > 0.001 ? (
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

export function MiniRing(props: {
  fraction: number
  size?: number
  lineWidth?: number
  color: DynamicShapeStyle
  trackColor: DynamicShapeStyle
}) {
  const size = props.size ?? 16
  const lineWidth = props.lineWidth ?? 2.4
  const fraction = Math.min(1, Math.max(0, props.fraction))
  return (
    <ZStack alignment="center" frame={{ width: size, height: size }}>
      <Circle
        stroke={{
          shapeStyle: props.trackColor,
          strokeStyle: { lineWidth, lineCap: "round" },
        }}
        frame={{ width: size, height: size }}
      />
      {fraction > 0.001 ? (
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
    </ZStack>
  )
}
