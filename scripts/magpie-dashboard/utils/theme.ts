import type { Color, DynamicShapeStyle } from "scripting"
import type { PaletteId } from "../models/types"

export interface ThemePalette {
  id: PaletteId
  name: string
  subtitle: string
  swatchHex: [string, string, string]
  canvas: DynamicShapeStyle
  surface: DynamicShapeStyle
  surfaceElevated: DynamicShapeStyle
  glassTint: DynamicShapeStyle
  hairline: DynamicShapeStyle
  inkPrimary: DynamicShapeStyle
  inkSecondary: DynamicShapeStyle
  inkMuted: DynamicShapeStyle
  accent: DynamicShapeStyle
  accentSoft: DynamicShapeStyle
  sage: DynamicShapeStyle
  sageSoft: DynamicShapeStyle
  iris: DynamicShapeStyle
  amber: DynamicShapeStyle
  amberSoft: DynamicShapeStyle
  coral: DynamicShapeStyle
  coralSoft: DynamicShapeStyle
  track: DynamicShapeStyle
  heatmapLevels: [DynamicShapeStyle, DynamicShapeStyle, DynamicShapeStyle, DynamicShapeStyle, DynamicShapeStyle]
  accentLightHex: string
  accentDarkHex: string
}

export const PALETTES: Record<PaletteId, ThemePalette> = {
  ceramicMist: {
    id: "ceramicMist",
    name: "霜瓷矿物",
    subtitle: "温润瓷白与低饱和矿物青绿，最贴合液态玻璃",
    swatchHex: ["#2F6B8A", "#2E7D64", "#B87333"],
    canvas: { light: "#F5F4F0", dark: "#131518" },
    surface: { light: "rgba(255, 255, 255, 0.78)", dark: "rgba(30, 33, 39, 0.74)" },
    surfaceElevated: { light: "rgba(255, 255, 255, 0.92)", dark: "rgba(40, 44, 52, 0.86)" },
    glassTint: { light: "rgba(248, 249, 251, 0.42)", dark: "rgba(32, 36, 44, 0.38)" },
    hairline: { light: "rgba(30, 36, 48, 0.08)", dark: "rgba(240, 244, 250, 0.10)" },
    inkPrimary: { light: "#1A1E24", dark: "#F1F3F6" },
    inkSecondary: { light: "#56606E", dark: "#A3ACB9" },
    inkMuted: { light: "#87909E", dark: "#6F7885" },
    accent: { light: "#2F6B8A", dark: "#69A9CA" },
    accentSoft: { light: "rgba(47, 107, 138, 0.12)", dark: "rgba(105, 169, 202, 0.16)" },
    sage: { light: "#2E7D64", dark: "#5FB598" },
    sageSoft: { light: "rgba(46, 125, 100, 0.12)", dark: "rgba(95, 181, 152, 0.16)" },
    iris: { light: "#656199", dark: "#9B97CE" },
    amber: { light: "#B67332", dark: "#DDA362" },
    amberSoft: { light: "rgba(182, 115, 50, 0.13)", dark: "rgba(221, 163, 98, 0.17)" },
    coral: { light: "#B84C4C", dark: "#DE7B7B" },
    coralSoft: { light: "rgba(184, 76, 76, 0.12)", dark: "rgba(222, 123, 123, 0.16)" },
    track: { light: "rgba(30, 38, 50, 0.08)", dark: "rgba(255, 255, 255, 0.10)" },
    heatmapLevels: [
      { light: "rgba(30, 38, 50, 0.055)", dark: "rgba(255, 255, 255, 0.065)" },
      { light: "rgba(47, 107, 138, 0.24)", dark: "rgba(105, 169, 202, 0.24)" },
      { light: "rgba(47, 107, 138, 0.48)", dark: "rgba(105, 169, 202, 0.46)" },
      { light: "rgba(47, 107, 138, 0.72)", dark: "rgba(105, 169, 202, 0.72)" },
      { light: "#2F6B8A", dark: "#79BCE0" },
    ],
    accentLightHex: "#2F6B8A",
    accentDarkHex: "#69A9CA",
  },

  nordicSlate: {
    id: "nordicSlate",
    name: "静谧石板",
    subtitle: "瑞士仪器感冷雾岩板，冰川钴蓝克制聚焦",
    swatchHex: ["#255C99", "#297373", "#5D6B82"],
    canvas: { light: "#F2F4F7", dark: "#10141B" },
    surface: { light: "rgba(255, 255, 255, 0.80)", dark: "rgba(25, 31, 41, 0.78)" },
    surfaceElevated: { light: "rgba(255, 255, 255, 0.94)", dark: "rgba(34, 41, 54, 0.88)" },
    glassTint: { light: "rgba(242, 246, 252, 0.42)", dark: "rgba(24, 31, 43, 0.40)" },
    hairline: { light: "rgba(19, 32, 51, 0.08)", dark: "rgba(220, 232, 248, 0.10)" },
    inkPrimary: { light: "#141B24", dark: "#EEF2F7" },
    inkSecondary: { light: "#4E5B6E", dark: "#9AA8BC" },
    inkMuted: { light: "#808DA1", dark: "#69778C" },
    accent: { light: "#255C99", dark: "#64A5E8" },
    accentSoft: { light: "rgba(37, 92, 153, 0.12)", dark: "rgba(100, 165, 232, 0.16)" },
    sage: { light: "#297373", dark: "#58B4B4" },
    sageSoft: { light: "rgba(41, 115, 115, 0.12)", dark: "rgba(88, 180, 180, 0.16)" },
    iris: { light: "#5D6B82", dark: "#94A5C0" },
    amber: { light: "#B37A2A", dark: "#DDB060" },
    amberSoft: { light: "rgba(179, 122, 42, 0.13)", dark: "rgba(221, 176, 96, 0.17)" },
    coral: { light: "#B0444E", dark: "#DD747E" },
    coralSoft: { light: "rgba(176, 68, 78, 0.12)", dark: "rgba(221, 116, 126, 0.16)" },
    track: { light: "rgba(20, 32, 50, 0.08)", dark: "rgba(230, 240, 255, 0.10)" },
    heatmapLevels: [
      { light: "rgba(20, 32, 50, 0.055)", dark: "rgba(230, 240, 255, 0.065)" },
      { light: "rgba(37, 92, 153, 0.24)", dark: "rgba(100, 165, 232, 0.24)" },
      { light: "rgba(37, 92, 153, 0.48)", dark: "rgba(100, 165, 232, 0.46)" },
      { light: "rgba(37, 92, 153, 0.72)", dark: "rgba(100, 165, 232, 0.72)" },
      { light: "#255C99", dark: "#78B8F5" },
    ],
    accentLightHex: "#255C99",
    accentDarkHex: "#64A5E8",
  },

  atelierPaper: {
    id: "atelierPaper",
    name: "暖纸墨韵",
    subtitle: "浅象牙纸感与暖黑曜底，橄榄绿与赤陶护眼舒适",
    swatchHex: ["#3A5A6B", "#4D774E", "#B07D2B"],
    canvas: { light: "#F7F3EA", dark: "#161412" },
    surface: { light: "rgba(255, 253, 248, 0.82)", dark: "rgba(35, 32, 29, 0.78)" },
    surfaceElevated: { light: "rgba(255, 254, 250, 0.95)", dark: "rgba(46, 42, 38, 0.88)" },
    glassTint: { light: "rgba(252, 248, 240, 0.44)", dark: "rgba(38, 34, 30, 0.40)" },
    hairline: { light: "rgba(48, 38, 28, 0.09)", dark: "rgba(248, 240, 228, 0.10)" },
    inkPrimary: { light: "#231F1B", dark: "#F3EEE6" },
    inkSecondary: { light: "#645B51", dark: "#B0A699" },
    inkMuted: { light: "#92887C", dark: "#7A7167" },
    accent: { light: "#3A5A6B", dark: "#7BA5BA" },
    accentSoft: { light: "rgba(58, 90, 107, 0.12)", dark: "rgba(123, 165, 186, 0.16)" },
    sage: { light: "#4D774E", dark: "#84B485" },
    sageSoft: { light: "rgba(77, 119, 78, 0.12)", dark: "rgba(132, 180, 133, 0.16)" },
    iris: { light: "#8C6F52", dark: "#C4A685" },
    amber: { light: "#B07D2B", dark: "#DBAE5D" },
    amberSoft: { light: "rgba(176, 125, 43, 0.13)", dark: "rgba(219, 174, 93, 0.17)" },
    coral: { light: "#AF4B3E", dark: "#DC7D70" },
    coralSoft: { light: "rgba(175, 75, 62, 0.12)", dark: "rgba(220, 125, 112, 0.16)" },
    track: { light: "rgba(48, 38, 28, 0.08)", dark: "rgba(250, 242, 232, 0.10)" },
    heatmapLevels: [
      { light: "rgba(48, 38, 28, 0.055)", dark: "rgba(250, 242, 232, 0.065)" },
      { light: "rgba(77, 119, 78, 0.25)", dark: "rgba(132, 180, 133, 0.25)" },
      { light: "rgba(77, 119, 78, 0.48)", dark: "rgba(132, 180, 133, 0.48)" },
      { light: "rgba(77, 119, 78, 0.72)", dark: "rgba(132, 180, 133, 0.72)" },
      { light: "#4D774E", dark: "#94C895" },
    ],
    accentLightHex: "#3A5A6B",
    accentDarkHex: "#7BA5BA",
  },
}

export const PALETTE_LIST: ThemePalette[] = [
  PALETTES.ceramicMist,
  PALETTES.nordicSlate,
  PALETTES.atelierPaper,
]

export function getTheme(paletteId?: PaletteId): ThemePalette {
  return PALETTES[paletteId || "ceramicMist"] || PALETTES.ceramicMist
}

/**
 * 全应用统一排版与节奏标尺（严格遵循 iOS HIG 与瑞士栅格比例）
 * - App 正文及标签不低于 11pt，确保阅读自然不吃力
 * - 同心圆角：外卡 22pt / 内嵌块 14pt / 胶囊 999
 */
export const Type = {
  hero: 32,
  metric: 24,
  stat: 18,
  section: 16,
  title: 15,
  body: 14,
  subhead: 13,
  caption: 12,
  micro: 11,
} as const

export const Space = {
  pageX: 16,
  sectionGap: 14,
  cardPad: 16,
  heroPad: 18,
  rowGap: 10,
  tight: 6,
  hair: 3,
} as const

export const Radius = {
  card: 22,
  inner: 14,
  control: 12,
  chip: 8,
} as const

export function isIOS26OrLater(): boolean {
  try {
    const raw = typeof Device !== "undefined" ? Device.systemVersion : "0"
    const version = parseFloat(raw || "0")
    return Number.isFinite(version) && version >= 26
  } catch {
    return false
  }
}

export function adaptiveProminentButtonStyle(): "glassProminent" | "borderedProminent" {
  return isIOS26OrLater() ? "glassProminent" : "borderedProminent"
}

export function adaptiveSecondaryButtonStyle(): "glass" | "bordered" {
  return isIOS26OrLater() ? "glass" : "bordered"
}

/**
 * 克制语义色：仅在剩余额度真正偏低时温和过渡，高余量保持静谧松石/青绿。
 */
export function quotaHealthColor(
  remainingPercent: number,
  isExhausted: boolean,
  theme: ThemePalette
): DynamicShapeStyle {
  if (isExhausted || remainingPercent <= 0) return theme.inkMuted
  if (remainingPercent <= 15) return theme.coral
  if (remainingPercent <= 38) return theme.amber
  if (remainingPercent <= 68) return theme.accent
  return theme.sage
}

export function quotaHealthToneLabel(remainingPercent: number, isExhausted: boolean): string {
  if (isExhausted || remainingPercent <= 0) return "已耗尽"
  if (remainingPercent <= 15) return "告急"
  if (remainingPercent <= 38) return "偏低"
  if (remainingPercent <= 68) return "适中"
  return "充裕"
}

export function providerSymbol(providerId: string): string {
  const key = (providerId || "").toLowerCase()
  if (key.includes("codex") || key.includes("openai") || key.includes("chatgpt")) return "sparkles"
  if (key.includes("claude") || key.includes("anthropic")) return "sun.max.fill"
  if (key.includes("gemini") || key.includes("agy") || key.includes("antigravity")) return "diamond.fill"
  if (key.includes("deepseek")) return "water.waves"
  if (key.includes("workbuddy")) return "briefcase.fill"
  if (key.includes("qoder") || key.includes("qwen")) return "hexagon.fill"
  if (key.includes("trae")) return "bolt.horizontal.fill"
  if (key.includes("copilot") || key.includes("github")) return "chevron.left.forwardslash.chevron.right"
  if (key.includes("zed")) return "bolt.fill"
  if (key.includes("glm") || key.includes("zhipu")) return "circle.hexagongrid.fill"
  if (key.includes("kimi") || key.includes("moonshot")) return "moon.stars.fill"
  if (key.includes("minimax")) return "waveform"
  return "cube.fill"
}

export function contextShareColor(key: string, theme: ThemePalette): DynamicShapeStyle {
  switch (key) {
    case "chat":
      return theme.accent
    case "files":
      return theme.sage
    case "results":
      return theme.amber
    case "system":
      return theme.iris
    case "tools":
      return { light: "#5A8094", dark: "#84B2C7" }
    case "skills":
      return { light: "#7C8A78", dark: "#A2B49D" }
    case "memory":
      return theme.coral
    default:
      return theme.inkMuted
  }
}

export function resolveSolidAccentColor(theme: ThemePalette): Color {
  return theme.accent as unknown as Color
}
