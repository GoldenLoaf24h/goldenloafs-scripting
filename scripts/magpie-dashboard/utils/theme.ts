import { gradient, type Color, type DynamicShapeStyle } from "scripting"

export const Type = {
  hero: 34,
  metric: 22,
  stat: 17,
  section: 15,
  title: 15,
  body: 14,
  subhead: 13,
  caption: 12,
  micro: 11,
} as const

export const Space = {
  pageX: 16,
  sectionGap: 12,
  cardPad: 15,
  heroPad: 16,
  rowGap: 10,
  tight: 6,
} as const

export const Radius = {
  hero: 22,
  card: 16,
  inner: 12,
  control: 10,
  chip: 8,
} as const

export const SystemTint = {
  accent: "systemIndigo" as Color,
  good: "#34C759" as Color,
  warn: "#FF9500" as Color,
  danger: "#FF3B30" as Color,
  info: "systemBlue" as Color,
  badgeBg: "quaternarySystemFill" as DynamicShapeStyle,
  track: "tertiarySystemFill" as DynamicShapeStyle,
  surface: "secondarySystemGroupedBackground" as DynamicShapeStyle,
  hairline: "separator" as DynamicShapeStyle,
} as const

export function isIOS26OrLater(): boolean {
  if (typeof Device === "undefined") return false
  const version = Number.parseFloat(Device.systemVersion || "0")
  return Number.isFinite(version) && version >= 26
}

export function supportsZoomTransition(): boolean {
  if (typeof Device === "undefined") return false
  const version = Number.parseInt(Device.systemVersion || "0", 10)
  return Number.isFinite(version) && version >= 18
}

export function adaptiveProminentButtonStyle(): "glassProminent" | "borderedProminent" {
  return isIOS26OrLater() ? "glassProminent" : "borderedProminent"
}

export function adaptiveSecondaryButtonStyle(): "glass" | "bordered" {
  return isIOS26OrLater() ? "glass" : "bordered"
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.min(1, Math.max(0, t)))
}

function rgbToHex(r: number, g: number, b: number): Color {
  const hex = (n: number) => n.toString(16).padStart(2, "0").toUpperCase()
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

/**
 * 100% -> 60% Emerald to Lime
 *  60% -> 40% Lime to Yellow
 *  40% -> 15% Yellow to Orange
 *  15% -> 0%  Orange to Red
 *  <=0%       System Gray
 */
export function remainingQuotaColor(
  remainingPercentage?: number | null,
  isExhausted?: boolean
): Color {
  if (
    isExhausted ||
    (remainingPercentage !== undefined &&
      remainingPercentage !== null &&
      remainingPercentage <= 0)
  ) {
    return "systemGray"
  }
  if (
    remainingPercentage === undefined ||
    remainingPercentage === null ||
    !Number.isFinite(remainingPercentage)
  ) {
    return "#34C759"
  }
  const rem = Math.min(100, Math.max(0, remainingPercentage))
  if (rem >= 60) {
    const t = (100 - rem) / 40
    return rgbToHex(lerpChannel(0x34, 0x8a, t), lerpChannel(0xc7, 0xdb, t), lerpChannel(0x59, 0x28, t))
  }
  if (rem >= 40) {
    const t = (60 - rem) / 20
    return rgbToHex(lerpChannel(0x8a, 0xff, t), lerpChannel(0xdb, 0xcc, t), lerpChannel(0x28, 0x00, t))
  }
  if (rem >= 15) {
    const t = (40 - rem) / 25
    return rgbToHex(lerpChannel(0xff, 0xff, t), lerpChannel(0xcc, 0x95, t), 0x00)
  }
  const t = (15 - rem) / 15
  return rgbToHex(0xff, lerpChannel(0x95, 0x3b, t), lerpChannel(0x00, 0x30, t))
}

export function quotaHealthColor(percent: number, isExhausted: boolean): Color {
  return remainingQuotaColor(percent, isExhausted)
}

export const QUOTA_SCALE: Color[] = [
  "#FF3B30",
  "#FF9500",
  "#FFCC00",
  "#8ADB28",
  "#34C759",
]

export function quotaHealthToneLabel(percent: number, isExhausted: boolean): string {
  if (!Number.isFinite(percent)) return "待刷新"
  if (isExhausted || percent <= 0) return "已耗尽"
  if (percent <= 15) return "告急"
  if (percent <= 40) return "偏低"
  if (percent <= 60) return "适中"
  return "充裕"
}

const gradientCache = new Map<string, DynamicShapeStyle>()

export function heroAccentGradient(hex: string): DynamicShapeStyle {
  const cached = gradientCache.get(hex)
  if (cached) return cached
  const clean = hex.startsWith("#") && hex.length === 7 ? hex : "#5856D6"
  const r = Number.parseInt(clean.slice(1, 3), 16)
  const g = Number.parseInt(clean.slice(3, 5), 16)
  const b = Number.parseInt(clean.slice(5, 7), 16)
  const style: DynamicShapeStyle = {
    light: gradient("linear", {
      colors: [`rgba(${r},${g},${b},0.06)`, `rgba(${r},${g},${b},0.20)`],
      startPoint: "topLeading",
      endPoint: "bottomTrailing",
    }),
    dark: gradient("linear", {
      colors: [`rgba(${r},${g},${b},0.10)`, `rgba(${r},${g},${b},0.28)`],
      startPoint: "topLeading",
      endPoint: "bottomTrailing",
    }),
  }
  gradientCache.set(hex, style)
  return style
}

export function spendHeroGradient(hasSavings: boolean, paused: boolean): DynamicShapeStyle {
  if (paused) return heroAccentGradient("#FF9500")
  return heroAccentGradient(hasSavings ? "#34C759" : "#5856D6")
}

export function quotaOverviewGradient(average: number | null): DynamicShapeStyle {
  if (average === null) return heroAccentGradient("#5856D6")
  const c = remainingQuotaColor(average)
  return heroAccentGradient(c === "systemGray" ? "#8E8E93" : String(c))
}

export const HEATMAP_LEVELS: readonly DynamicShapeStyle[] = [
  "quaternarySystemFill",
  "rgba(88,86,214,0.24)",
  "rgba(88,86,214,0.46)",
  "rgba(88,86,214,0.72)",
  "systemIndigo",
]

export function contextShareColor(key: string): Color {
  switch (key) {
    case "chat": return "systemIndigo"
    case "files": return "systemTeal"
    case "results": return "systemOrange"
    case "system": return "systemPurple"
    case "tools": return "systemBlue"
    case "skills": return "systemGreen"
    case "memory": return "systemRed"
    default: return "systemGray"
  }
}
