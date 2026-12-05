import {
  Button,
  Capsule,
  Circle,
  GlassEffectContainer,
  HStack,
  NamespaceReader,
  RoundedRectangle,
  Text,
  VStack,
  type DynamicShapeStyle,
} from "scripting"
import { Motion, hapticSelection, runWithSpring } from "../utils/motion"
import { getTheme, isIOS26OrLater, Radius, Type } from "../utils/theme"
import type { PaletteId } from "../models/types"

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export function SegmentedControl<T extends string>(props: {
  options: Array<SegmentedOption<T>>
  value: T
  onChange: (value: T) => void
  paletteId?: PaletteId
  size?: "compact" | "regular"
  fullWidth?: boolean
}) {
  const theme = getTheme(props.paletteId)
  const compact = props.size === "compact"
  const height = compact ? 32 : 38
  const useGlass = isIOS26OrLater()
  const fontSize = compact ? Type.caption : Type.subhead

  return (
    <NamespaceReader>
      {(namespace: unknown) => {
        const bar = (
          <HStack
            spacing={3}
            padding={3}
            background={<Capsule fill={theme.track} />}
            frame={props.fullWidth ? { maxWidth: "infinity", height } : { height }}
            animation={
              Motion.surfaceSpring()
                ? { animation: Motion.surfaceSpring()!, value: props.value }
                : undefined
            }
          >
            {props.options.map((option) => {
              const selected = option.value === props.value
              return (
                <Button
                  key={option.value}
                  action={() => {
                    if (selected) return
                    hapticSelection()
                    runWithSpring(() => props.onChange(option.value), Motion.surfaceSpring())
                  }}
                  buttonStyle="plain"
                  frame={props.fullWidth ? { maxWidth: "infinity", maxHeight: "infinity" } : { maxHeight: "infinity" }}
                  padding={{ horizontal: compact ? 11 : 14, vertical: 5 }}
                  background={
                    selected ? (
                      <Capsule
                        fill={useGlass ? theme.glassTint : theme.surfaceElevated}
                        shadow={{ color: "rgba(0,0,0,0.06)", radius: 4, x: 0, y: 1 }}
                      />
                    ) : undefined
                  }
                  glassEffect={selected && useGlass ? { type: "capsule" } : undefined}
                  glassEffectID={selected && useGlass ? { id: "active-seg", namespace } : undefined}
                  glassEffectTransition={selected && useGlass ? "matchedGeometry" : undefined}
                >
                  <Text
                    font={fontSize}
                    fontWeight={selected ? "semibold" : "medium"}
                    foregroundStyle={selected ? theme.inkPrimary : theme.inkSecondary}
                    lineLimit={1}
                    fixedSize={props.fullWidth ? undefined : { horizontal: true, vertical: false }}
                  >
                    {option.label}
                  </Text>
                </Button>
              )
            })}
          </HStack>
        )

        if (useGlass) {
          return <GlassEffectContainer>{bar}</GlassEffectContainer>
        }
        return bar
      }}
    </NamespaceReader>
  )
}

export function SignalChip(props: {
  label: string
  value: string
  detail?: string
  color: DynamicShapeStyle
  paletteId?: PaletteId
}) {
  const theme = getTheme(props.paletteId)
  return (
    <VStack
      alignment="leading"
      spacing={5}
      padding={{ horizontal: 13, vertical: 11 }}
      background={
        <RoundedRectangle
          cornerRadius={Radius.inner}
          style="continuous"
          fill={theme.surfaceElevated}
          stroke={{ shapeStyle: theme.hairline, strokeStyle: { lineWidth: 0.5 } }}
        />
      }
      frame={{ maxWidth: "infinity", alignment: "leading" }}
    >
      <HStack spacing={5} alignment="center">
        <Circle fill={props.color} frame={{ width: 6, height: 6 }} />
        <Text font={Type.caption} fontWeight="medium" foregroundStyle={theme.inkSecondary} lineLimit={1}>
          {props.label}
        </Text>
      </HStack>
      <Text
        font={Type.stat}
        fontWeight="semibold"
        foregroundStyle={theme.inkPrimary}
        monospacedDigit={true}
        minScaleFactor={0.82}
        allowsTightening={true}
        lineLimit={1}
        contentTransition="numericText"
      >
        {props.value}
      </Text>
      {props.detail ? (
        <Text font={Type.micro} foregroundStyle={theme.inkMuted} monospacedDigit={true} lineLimit={1}>
          {props.detail}
        </Text>
      ) : null}
    </VStack>
  )
}
