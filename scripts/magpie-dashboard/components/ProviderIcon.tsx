import {
  gradient,
  Image,
  Path,
  RoundedRectangle,
  Script,
  Text,
  useEffect,
  useState,
  ZStack,
  type Color,
  type DynamicShapeStyle,
} from "scripting"
import type { MagpieConnectionConfig } from "../models/types"
import { MagpieRemoteClient } from "../services/magpie_client"
import { BUNDLED_ICONS_B64 } from "../utils/bundled_icons"

const EXACT_ICON_MAP: Record<string, string> = {
  magpie: "magpie",
  "codex-color": "codex",
  "claudecode-color": "claudeCode",
  "claude-color": "claude",
  "antigravity-color": "antigravity",
  "workbuddy-color": "workBuddy",
  "deepseek-color": "deepSeek",
  "gemini-color": "gemini",
  "zhipu-color": "zhipu",
  "qwen-color": "qwenCloud",
  "minimax-color": "miniMaxChina",
  qoder: "qoderChina",
  trae: "trae",
  zed: "zed",
  typesafe: "typeSafe",
  vscode: "vscode",
  hermes: "hermes",
  nousresearch: "nousPortal",
  "file:40acbfb132ea0458.png": "raccoon",
  "file:33fdbde9f5f8ea57.svg": "codeArts",
  "file:9268901982a8f02b.svg": "autoClaw",
  "file:0179afd347c73428.ico": "supergpt",
  "file:ce1f2ac07efcfff8.svg": "tokenFuture",
}

const ALIASES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^magpie\b/, "magpie"],
  [/^(?:claude-?code|claudecode)\b/, "claudeCode"],
  [/^claude-?desktop\b/, "claude"],
  [/^claude\b/, "claude"],
  [/^anthropic\b/, "anthropic"],
  [/^(?:openai-?api|openaiapi)\b/, "openAIAPI"],
  [/^(?:codex|openai|chatgpt)\b/, "codex"],
  [/^(?:agy|antigravity)\b/, "antigravity"],
  [/^(?:gemini|google)\b/, "gemini"],
  [/^(?:deepseek|ds-?bot)\b/, "deepSeek"],
  [/^workbuddy\b/, "workBuddy"],
  [/^qoder[- ]?(?:international|global)\b/, "qoderInternational"],
  [/^qoder(?:\b|[- ]?cn|[- ]?china)/, "qoderChina"],
  [/^(?:qwen|dashscope)\b/, "qwenCloud"],
  [/^(?:alibaba|aliyun)[ -]?token\b/, "alibabaTokenPlan"],
  [/^(?:alibaba|aliyun)\b/, "alibabaCodingPlan"],
  [/^trae\b/, "trae"],
  [/^zed\b/, "zed"],
  [/^(?:typesafe|jev)\b/, "typeSafe"],
  [/^vscode\b/, "vscode"],
  [/^hermes\b/, "hermes"],
  [/^(?:nous|nousresearch)\b/, "nousPortal"],
  [/^(?:raccoon|小浣熊|商汤)/, "raccoon"],
  [/^(?:codearts|huawei)/, "codeArts"],
  [/^autoclaw\b/, "autoClaw"],
  [/^supergpt\b/, "supergpt"],
  [/^tokenfuture\b/, "tokenFuture"],
  [/^sub2api\b/, "sub2api"],
  [/^(?:copilot|github[ -]?copilot)\b/, "copilot"],
  [/^zhipu\b/, "zhipu"],
  [/^(?:zai|z-ai|glm)\b/, "zai"],
  [/^kimi\b/, "kimiCode"],
  [/^moonshot\b/, "moonshot"],
  [/^minimax[- ]?(?:international|global)\b/, "miniMaxInternational"],
  [/^minimax\b/, "miniMaxChina"],
  [/^cursor\b/, "cursor"],
  [/^kiro\b/, "kiro"],
  [/^(?:factory|droid)\b/, "factory"],
  [/^opencode\b/, "openCodeGo"],
  [/^supergrok\b/, "superGrok"],
  [/^grokbot\b/, "grokBot"],
  [/^(?:xai|grok)\b/, "xaiAPI"],
  [/^mistral\b/, "mistral"],
  [/^(?:volcengine|ark)\b/, "volcengine"],
  [/^perplexity\b/, "perplexity"],
  [/^ollama\b/, "ollamaCloud"],
  [/^hugging/, "huggingFace"],
  [/^windsurf\b/, "windsurf"],
  [/^warp\b/, "warp"],
  [/^poe\b/, "poe"],
  [/^manus\b/, "manus"],
  [/^v0\b/, "v0"],
  [/^newapi\b/, "newAPI"],
  [/^litellm\b/, "liteLLM"],
  [/^zenmux\b/, "zenMux"],
  [/^stepfun\b/, "stepFun"],
  [/^xiaomi/, "xiaomiCodingPlan"],
  [/^amp\b/, "amp"],
  [/^augment/, "augmentCode"],
  [/^cline/, "clinePass"],
  [/^kilo/, "kiloCode"],
  [/^longcat/, "longCat"],
  [/^raycast/, "raycastAI"],
  [/^vercel/, "vercelAIGateway"],
]

const MAGPIE_PNG_ICONS = new Set([
  "aigocode", "crush", "zcode", "alma", "hanako", "cindy", "lody", "typesafe",
  "atomcode", "snow", "mlx-serve", "gpustack", "mothx", "zoo-code",
  "kimi-code-desktop", "catpaw", "openbot", "avibe", "kun", "nowledge-mem",
  "orca", "pi-desktop", "popagent", "hindsight",
])

type RGB = readonly [number, number, number]

/**
 * Pre-mapped brand colors for instant O(1) card tinting without blocking main-thread
 * pixel quantization (`dominantColors`) during list scrolling.
 */
const STATIC_BRAND_RGB: Record<string, RGB> = {
  codex: [16, 163, 127],
  openAIAPI: [16, 163, 127],
  claude: [217, 119, 87],
  claudeCode: [217, 119, 87],
  anthropic: [217, 119, 87],
  gemini: [66, 133, 244],
  antigravity: [88, 101, 242],
  deepSeek: [77, 107, 254],
  workBuddy: [45, 160, 235],
  miniMaxChina: [232, 74, 122],
  miniMaxInternational: [232, 74, 122],
  zhipu: [56, 117, 246],
  zai: [56, 117, 246],
  qwenCloud: [108, 92, 231],
  alibabaCodingPlan: [255, 106, 0],
  alibabaTokenPlan: [255, 106, 0],
  kimiCode: [42, 128, 255],
  moonshot: [42, 128, 255],
  cursor: [94, 106, 210],
  copilot: [110, 84, 148],
  zed: [59, 130, 246],
  trae: [34, 197, 94],
  windsurf: [16, 185, 129],
  xaiAPI: [110, 118, 129],
  superGrok: [110, 118, 129],
  mistral: [249, 115, 22],
  volcengine: [51, 112, 255],
  raccoon: [99, 102, 241],
  codeArts: [220, 38, 38],
  typeSafe: [14, 165, 233],
  qoderChina: [37, 99, 235],
  qoderInternational: [37, 99, 235],
  magpie: [88, 86, 214],
}

const NEUTRAL_BRAND: RGB = [110, 122, 146]

const uiImageCache = new Map<string, UIImage | null>()
const remoteImageCache = new Map<string, UIImage | null>()
const remotePending = new Map<string, Promise<UIImage | null>>()
const cardFillCache = new Map<string, DynamicShapeStyle>()
let activeConnection: MagpieConnectionConfig | null = null

export function setIconRemoteConnection(conn: MagpieConnectionConfig | null): void {
  if (
    activeConnection?.baseUrl === conn?.baseUrl &&
    activeConnection?.webKey === conn?.webKey
  ) {
    return
  }
  activeConnection = conn
  remoteImageCache.clear()
  remotePending.clear()
}

export function providerAsset(id?: string, icon?: string): string | undefined {
  const rawIcon = typeof icon === "string" ? icon.trim() : ""
  if (rawIcon) {
    const exact = Object.hasOwn(EXACT_ICON_MAP, rawIcon.toLowerCase()) ? EXACT_ICON_MAP[rawIcon.toLowerCase()] : undefined
    if (exact) return exact
    const cleanIcon = rawIcon.replace(/-color$/i, "").replace(/_/g, "-").toLowerCase()
    const matchedIcon = ALIASES.find(
      ([pattern, name]) => cleanIcon === name.toLowerCase() || pattern.test(cleanIcon)
    )?.[1]
    if (matchedIcon) return matchedIcon
  }
  const rawId = typeof id === "string" ? id.trim() : ""
  if (!rawId) return undefined
  const exactId = Object.hasOwn(EXACT_ICON_MAP, rawId.toLowerCase()) ? EXACT_ICON_MAP[rawId.toLowerCase()] : undefined
  if (exactId) return exactId
  const key = rawId.replace(/_/g, "-").toLowerCase()
  return ALIASES.find(([pattern, name]) => key === name.toLowerCase() || pattern.test(key))?.[1]
}

function remoteIconPath(icon?: string): string | null {
  const raw = typeof icon === "string" ? icon.trim() : ""
  if (!raw) return null
  if (raw.startsWith("file:")) {
    const file = raw.slice(5)
    if (/^[a-z0-9_-]{1,80}\.(png|jpg|jpeg|webp|ico)$/i.test(file)) {
      return `/api/icons/${encodeURIComponent(file)}`
    }
    return null
  }
  if (MAGPIE_PNG_ICONS.has(raw.toLowerCase())) {
    return `/icons/${encodeURIComponent(raw)}.png`
  }
  return null
}

export function getProviderUIImage(id?: string, icon?: string): UIImage | null {
  const asset = providerAsset(id, icon)
  if (asset) {
    if (!uiImageCache.has(asset)) {
      let image: UIImage | null = null
      try {
        const iconPath = Path.join(Script.directory, "assets", "icons", `${asset}.png`)
        if (FileManager.existsSync(iconPath)) {
          image = UIImage.fromFile(iconPath) ?? null
        }
      } catch {}
      if (!image && Object.hasOwn(BUNDLED_ICONS_B64, asset)) {
        try {
          const data = Data.fromBase64String(BUNDLED_ICONS_B64[asset])
          if (data) image = UIImage.fromData(data) ?? null
        } catch {}
      }
      uiImageCache.set(asset, image)
    }
    const bundled = uiImageCache.get(asset) ?? null
    if (bundled) return bundled
  }
  const remotePath = remoteIconPath(icon)
  if (remotePath && remoteImageCache.has(remotePath)) {
    return remoteImageCache.get(remotePath) ?? null
  }
  return null
}

async function loadRemoteIconImage(remotePath: string): Promise<UIImage | null> {
  if (remoteImageCache.has(remotePath)) return remoteImageCache.get(remotePath) ?? null
  const existing = remotePending.get(remotePath)
  if (existing) return existing
  if (!activeConnection) return null
  const conn = activeConnection
  const task = (async () => {
    try {
      const client = new MagpieRemoteClient(conn, undefined, 6_000)
      const data = await client.fetchIconData(remotePath)
      if (!data || conn !== activeConnection) return null
      const img = UIImage.fromData(data) ?? null
      if (img && remoteImageCache.size < 64) remoteImageCache.set(remotePath, img)
      return img
    } catch {
      return null
    } finally {
      if (conn === activeConnection) remotePending.delete(remotePath)
    }
  })()
  remotePending.set(remotePath, task)
  return task
}

function blend(brand: RGB, surface: RGB, fraction: number, opacity: number): Color {
  const [r, g, b] = brand.map((channel, i) =>
    Math.round(channel * fraction + surface[i] * (1 - fraction))
  )
  return `rgba(${r},${g},${b},${opacity})`
}

export function providerCardFill(id?: string, icon?: string): DynamicShapeStyle {
  const asset = providerAsset(id, icon)
  const cacheKey = asset || (icon || id || "neutral").toLowerCase()
  const cached = cardFillCache.get(cacheKey)
  if (cached) return cached

  const brand: RGB = (asset && STATIC_BRAND_RGB[asset]) || NEUTRAL_BRAND
  const white: RGB = [255, 255, 255]
  const darkBase: RGB = [24, 27, 36]
  const darkEnd: RGB = [34, 38, 48]

  const fill: DynamicShapeStyle = {
    light: gradient("linear", {
      colors: [blend(brand, white, 0.16, 0.96), blend(brand, white, 0.03, 0.98)],
      startPoint: "topLeading",
      endPoint: "bottomTrailing",
    }),
    dark: gradient("linear", {
      colors: [blend(brand, darkBase, 0.20, 0.94), blend(brand, darkEnd, 0.04, 0.96)],
      startPoint: "topLeading",
      endPoint: "bottomTrailing",
    }),
  }
  cardFillCache.set(cacheKey, fill)
  return fill
}

export function ProviderIcon(props: {
  id?: string
  icon?: string
  name?: string
  size?: number
  dimmed?: boolean
  opacity?: number
}) {
  const { id = "", icon, name, size = 34, dimmed = false, opacity } = props
  const immediate = getProviderUIImage(id, icon)
  const remotePath = !immediate ? remoteIconPath(icon) : null
  const conn = activeConnection
  const [remoteImg, setRemoteImg] = useState<{ path: string; conn: typeof activeConnection; image: UIImage } | null>(null)

  useEffect(() => {
    if (!remotePath) return
    let cancelled = false
    void loadRemoteIconImage(remotePath).then((img) => {
      if (!cancelled && img && conn === activeConnection) setRemoteImg({ path: remotePath, conn, image: img })
    })
    return () => {
      cancelled = true
    }
  }, [remotePath, conn])

  const uiImage = immediate ?? (remoteImg?.path === remotePath && remoteImg.conn === conn ? remoteImg.image : null)
  const cornerRadius = Math.round(size * 0.26)
  const innerSize = Math.round(size * 0.68)
  const caption = (name || id || "M").trim()
  const monogram = Array.from(caption.match(/[\p{L}\p{N}]+/u)?.[0] ?? "M")
    .slice(0, 2)
    .join("")
    .toUpperCase()

  return (
    <ZStack
      frame={{ width: size, height: size }}
      opacity={dimmed ? 0.55 : opacity ?? 1}
      accessibilityHidden={true}
    >
      <RoundedRectangle
        cornerRadius={cornerRadius}
        style="continuous"
        fill="quaternarySystemFill"
      />
      {uiImage ? (
        <Image
          image={uiImage}
          renderingMode="original"
          resizable={true}
          scaleToFit={true}
          interpolation="high"
          antialiased={true}
          frame={{ width: innerSize, height: innerSize }}
        />
      ) : (
        <Text
          font={Math.max(10, Math.round(size * 0.34))}
          fontWeight="semibold"
          foregroundStyle="secondaryLabel"
        >
          {monogram}
        </Text>
      )}
    </ZStack>
  )
}
