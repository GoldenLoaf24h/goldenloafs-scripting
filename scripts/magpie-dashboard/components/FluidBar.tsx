import {
  GeometryReader,
  HStack,
  RoundedRectangle,
  ZStack,
  type DynamicShapeStyle,
} from "scripting"
import { Motion } from "../utils/motion"

export function FluidBar(props: {
  fraction: number
  color: DynamicShapeStyle
  trackColor: DynamicShapeStyle
  height?: number
  radius?: number
  animation?: Animation
  animated?: boolean
}) {
  const height = props.height ?? 7
  const radius = props.radius ?? height / 2
  const fraction = Math.min(1, Math.max(0, Number.isFinite(props.fraction) ? props.fraction : 0))
  const anim = props.animated === false ? undefined : props.animation ?? Motion.fluidProgress()
  return (
    <GeometryReader frame={{ maxWidth: "infinity", height }}>
      {(proxy: { size: { width: number; height: number } }) => {
        const totalW = Math.max(0, proxy.size.width)
        const fillW = fraction <= 0.001 ? 0 : Math.max(height, totalW * fraction)
        return (
          <ZStack
            alignment="leading"
            frame={{ width: totalW, height }}
            animation={anim ? { animation: anim, value: fraction } : undefined}
          >
            <RoundedRectangle
              cornerRadius={radius}
              style="continuous"
              fill={props.trackColor}
              frame={{ width: totalW, height }}
            />
            {fillW > 0 ? (
              <RoundedRectangle
                cornerRadius={radius}
                style="continuous"
                fill={props.color}
                frame={{ width: Math.min(totalW, fillW), height }}
              />
            ) : null}
          </ZStack>
        )
      }}
    </GeometryReader>
  )
}

export function SegmentedFluidBar(props: {
  segments: Array<{ fraction: number; color: DynamicShapeStyle; label?: string }>
  trackColor: DynamicShapeStyle
  height?: number
  gap?: number
}) {
  const height = props.height ?? 8
  const gap = props.gap ?? 2.5
  const visible = props.segments.filter((s) => Number.isFinite(s.fraction) && s.fraction > 0.005)
  if (visible.length === 0) {
    return (
      <RoundedRectangle
        cornerRadius={height / 2}
        style="continuous"
        fill={props.trackColor}
        frame={{ maxWidth: "infinity", height }}
      />
    )
  }
  const sum = visible.reduce((acc, s) => acc + s.fraction, 0) || 1
  return (
    <GeometryReader frame={{ maxWidth: "infinity", height }}>
      {(proxy: { size: { width: number; height: number } }) => {
        const totalW = Math.max(0, proxy.size.width)
        const usableW = Math.max(0, totalW - gap * Math.max(0, visible.length - 1))
        return (
          <HStack spacing={gap} frame={{ width: totalW, height }}>
            {visible.map((segment, index) => {
              const segW = Math.max(3, (segment.fraction / sum) * usableW)
              return (
                <RoundedRectangle
                  key={`${index}`}
                  cornerRadius={height / 2}
                  style="continuous"
                  fill={segment.color}
                  frame={{ width: segW, height }}
                />
              )
            })}
          </HStack>
        )
      }}
    </GeometryReader>
  )
}
