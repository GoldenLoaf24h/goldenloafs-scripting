import {
  Button,
  HStack,
  Image,
  RoundedRectangle,
  Text,
  VStack,
  type VirtualNode,
} from "scripting"
import { getTheme, Radius, Space, Type } from "../utils/theme"
import type { PaletteId } from "../models/types"

export function SkeletonBlock(props: {
  height?: number
  radius?: number
  paletteId?: PaletteId
  width?: number
}) {
  const theme = getTheme(props.paletteId)
  return (
    <RoundedRectangle
      cornerRadius={props.radius ?? 12}
      style="continuous"
      fill={theme.track}
      frame={
        typeof props.width === "number"
          ? { width: props.width, height: props.height ?? 14 }
          : { maxWidth: "infinity", height: props.height ?? 14 }
      }
    />
  )
}

export function SkeletonCard(props: { paletteId?: PaletteId; height?: number }) {
  const theme = getTheme(props.paletteId)
  return (
    <VStack
      alignment="leading"
      spacing={12}
      padding={Space.cardPad}
      frame={{ maxWidth: "infinity", minHeight: props.height ?? 118 }}
      background={<RoundedRectangle cornerRadius={Radius.card} style="continuous" fill={theme.surface} />}
    >
      <HStack spacing={10}>
        <RoundedRectangle cornerRadius={10} style="continuous" fill={theme.track} frame={{ width: 36, height: 36 }} />
        <VStack alignment="leading" spacing={6} frame={{ maxWidth: "infinity" }}>
          <SkeletonBlock height={13} width={112} paletteId={props.paletteId} />
          <SkeletonBlock height={10} width={72} paletteId={props.paletteId} />
        </VStack>
      </HStack>
      <SkeletonBlock height={8} radius={4} paletteId={props.paletteId} />
      <SkeletonBlock height={8} radius={4} width={196} paletteId={props.paletteId} />
    </VStack>
  )
}

export function QuietEmptyState(props: {
  systemImage: string
  title: string
  message: string
  paletteId?: PaletteId
  action?: VirtualNode
}) {
  const theme = getTheme(props.paletteId)
  return (
    <VStack
      alignment="center"
      spacing={10}
      padding={{ horizontal: 24, vertical: 28 }}
      frame={{ maxWidth: "infinity" }}
    >
      <Image
        systemName={props.systemImage}
        font={30}
        foregroundStyle={theme.inkMuted}
      />
      <Text font={Type.section} fontWeight="semibold" foregroundStyle={theme.inkPrimary} multilineTextAlignment="center">
        {props.title}
      </Text>
      <Text
        font={Type.subhead}
        foregroundStyle={theme.inkSecondary}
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
  paletteId?: PaletteId
  actionLabel?: string
  onAction?: () => void
}) {
  const theme = getTheme(props.paletteId)
  const color =
    props.tone === "amber"
      ? theme.amber
      : props.tone === "coral"
      ? theme.coral
      : props.tone === "sage"
      ? theme.sage
      : theme.accent
  const bg =
    props.tone === "amber"
      ? theme.amberSoft
      : props.tone === "coral"
      ? theme.coralSoft
      : props.tone === "sage"
      ? theme.sageSoft
      : theme.accentSoft
  return (
    <HStack
      alignment="center"
      spacing={10}
      padding={{ horizontal: 14, vertical: 12 }}
      background={<RoundedRectangle cornerRadius={Radius.inner} style="continuous" fill={bg} />}
      frame={{ maxWidth: "infinity" }}
    >
      <Image systemName={props.icon} font={16} foregroundStyle={color} />
      <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
        <Text font={Type.subhead} fontWeight="semibold" foregroundStyle={color} lineLimit={1}>
          {props.title}
        </Text>
        <Text font={Type.caption} foregroundStyle={theme.inkSecondary} lineSpacing={2} lineLimit={2}>
          {props.message}
        </Text>
      </VStack>
      {props.actionLabel && props.onAction ? (
        <Button
          buttonStyle="plain"
          action={props.onAction}
          fixedSize={{ horizontal: true, vertical: false }}
          layoutPriority={1}
        >
          <Text
            font={Type.caption}
            fontWeight="semibold"
            foregroundStyle={color}
            padding={{ horizontal: 6, vertical: 4 }}
          >
            {props.actionLabel}
          </Text>
        </Button>
      ) : null}
    </HStack>
  )
}
