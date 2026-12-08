import {
  AccessoryWidgetBackground,
  Button,
  Circle,
  Gauge,
  HStack,
  Image,
  ProgressView,
  RoundedRectangle,
  Spacer,
  Text,
  VStack,
  Widget,
  ZStack,
  type DynamicShapeStyle,
} from "scripting"
import { RefreshMagpieWidgetIntent } from "../app_intents"
import type { NormalizedQuotaCard, WidgetSnapshotPayload } from "../models/types"
import {
  formatClockHHMM,
  formatCount,
  formatCountdownShort,
  formatMoney,
  subscriptionStatus,
} from "../utils/format"
import { quotaHealthColor, SystemTint } from "../utils/theme"
import { ProviderIcon } from "../components/ProviderIcon"

function isWidgetTransparentContext(payload: WidgetSnapshotPayload): boolean {
  if (payload.transparentStyle === "clear") return true
  if (payload.transparentStyle === "frosted") return false
  try {
    if (Widget.isTransparentMode || Widget.isBlurMode || Widget.isTransparentBackground) {
      return true
    }
  } catch {}
  return false
}

function parseWidgetMode(): { mode: "auto" | "spend" | "quota" | "overview"; filters: string[] } {
  const raw = typeof Widget.parameter === "string" ? Widget.parameter.trim() : ""
  if (!raw) return { mode: "auto", filters: [] }
  const low = raw.toLowerCase()
  if (low === "spend" || low === "cost" || low === "花费") return { mode: "spend", filters: [] }
  if (low === "quota" || low === "quotas" || low === "额度") return { mode: "quota", filters: [] }
  if (low === "overview" || low === "now" || low === "总览") return { mode: "overview", filters: [] }
  const tokens = raw
    .split(/[,，\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  return { mode: "auto", filters: tokens }
}

function pickQuotas(quotas: NormalizedQuotaCard[], filters: string[], limit: number): NormalizedQuotaCard[] {
  if (filters.length === 0) return quotas.slice(0, limit)
  const matched = quotas.filter((q) => {
    const hay = `${q.provider} ${q.name} ${q.plan}`.toLowerCase()
    return filters.some((f) => hay.includes(f))
  })
  return (matched.length > 0 ? matched : quotas).slice(0, limit)
}

function RefreshChip({ payload }: { payload: WidgetSnapshotPayload }) {
  const label = payload.isRefreshing ? "刷新中" : formatClockHHMM(payload.fetchedAt)
  return (
    <Button intent={RefreshMagpieWidgetIntent(undefined)} buttonStyle="plain" fixedSize={{ horizontal: true, vertical: false }}>
      <HStack spacing={3} alignment="center">
        <Image systemName="arrow.clockwise" font={9.5} foregroundStyle="secondaryLabel" />
        <Text font={10} fontWeight="medium" foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {label}
        </Text>
      </HStack>
    </Button>
  )
}

function MiniPulseBars({ series, height = 28 }: { series: Array<{ label: string; calls: number }>; height?: number }) {
  const slice = series.slice(-12)
  const padded =
    slice.length < 12
      ? [...Array.from({ length: 12 - slice.length }, (_, i) => ({ label: `p-${i}`, calls: 0 })), ...slice]
      : slice
  const maxVal = Math.max(1, ...padded.map((b) => Number(b.calls || 0)))
  return (
    <HStack alignment="bottom" spacing={3.5} frame={{ maxWidth: "infinity", height }}>
      {padded.map((b, idx) => {
        const ratio = Number(b.calls || 0) / maxVal
        const h = Math.max(4, Math.round(ratio * height))
        const isPeak = ratio >= 0.72
        return (
          <RoundedRectangle
            key={`${b.label}-${idx}`}
            cornerRadius={2.5}
            style="continuous"
            fill={isPeak ? SystemTint.accent : SystemTint.badgeBg}
            frame={{ maxWidth: "infinity", height: h }}
            widgetAccentable={isPeak}
          />
        )
      })}
    </HStack>
  )
}

function QuotaLine({ quota }: { key?: string; quota: NormalizedQuotaCard }) {
  const win = quota.primaryWindow
  const pct = Math.round(win.remainingPercent)
  const color = quotaHealthColor(pct, quota.isExhausted)
  const cd = quota.hasRealWindows ? formatCountdownShort(win.resetSecs, win.resetsAt) : ""
  return (
    <VStack spacing={3} frame={{ maxWidth: "infinity" }}>
      <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
        <ProviderIcon id={quota.provider} icon={quota.icon} name={quota.name} size={18} />
        <Text font={12} fontWeight="semibold" lineLimit={1}>
          {quota.name}
        </Text>
        <Spacer />
        {cd ? (
          <Text font={10} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
            {cd}
          </Text>
        ) : null}
        <Text font={12} fontWeight="bold" fontDesign="rounded" foregroundStyle={color} monospacedDigit={true} lineLimit={1} widgetAccentable={true}>
          {quota.hasRealWindows ? `${pct}%` : quota.balanceText || quota.plan || "—"}
        </Text>
      </HStack>
      {quota.hasRealWindows ? (
        <ProgressView value={Math.min(1, Math.max(0, win.remainingPercent / 100))} total={1} progressViewStyle="linear" tint={color} />
      ) : null}
    </VStack>
  )
}

function SmallWidget({ payload }: { payload: WidgetSnapshotPayload }) {
  const { mode, filters } = parseWidgetMode()
  const top = pickQuotas(payload.quotas, filters, 1)[0]
  const showQuota = mode === "quota" || (filters.length > 0 && Boolean(top))

  if (showQuota && top) {
    const pct = Math.round(top.primaryWindow.remainingPercent)
    const color = quotaHealthColor(pct, top.isExhausted)
    return (
      <VStack alignment="leading" spacing={8} padding={14} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <ProviderIcon id={top.provider} icon={top.icon} name={top.name} size={22} />
          <Spacer />
          <RefreshChip payload={payload} />
        </HStack>
        <Spacer minLength={0} />
        <Text font={12} fontWeight="semibold" foregroundStyle="secondaryLabel" lineLimit={1}>
          {top.name}
        </Text>
        <Text font={28} fontWeight="bold" fontDesign="rounded" foregroundStyle={color} monospacedDigit={true} lineLimit={1} widgetAccentable={true}>
          {top.hasRealWindows ? `${pct}%` : top.balanceText || top.plan || "—"}
        </Text>
        {top.hasRealWindows ? (
          <ProgressView value={Math.min(1, Math.max(0, pct / 100))} total={1} progressViewStyle="linear" tint={color} />
        ) : null}
        <Text font={10.5} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {top.hasRealWindows ? formatCountdownShort(top.primaryWindow.resetSecs, top.primaryWindow.resetsAt) || top.primaryWindow.displayName : subscriptionStatus(top.until)}
        </Text>
      </VStack>
    )
  }

  return (
    <VStack alignment="leading" spacing={6} padding={14} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
      <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
        <Circle fill={payload.gatewayPaused ? SystemTint.warn : SystemTint.good} frame={{ width: 7, height: 7 }} />
        <Text font={11.5} fontWeight="semibold" foregroundStyle="secondaryLabel" lineLimit={1}>
          Magpie
        </Text>
        <Spacer />
        <RefreshChip payload={payload} />
      </HStack>
      <Spacer minLength={0} />
      <Text font={25} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} lineLimit={1} minScaleFactor={0.75} widgetAccentable={true}>
        {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
      </Text>
      {payload.todaySavedUsd > 0 ? (
        <Text font={11} fontWeight="semibold" foregroundStyle={SystemTint.good} monospacedDigit={true} lineLimit={1}>
          {`已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`}
        </Text>
      ) : (
        <Text font={11} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {`${formatCount(payload.todayCalls)} 次调用`}
        </Text>
      )}
      <MiniPulseBars series={payload.todaySeries} height={24} />
    </VStack>
  )
}

function MediumWidget({ payload }: { payload: WidgetSnapshotPayload }) {
  const { filters } = parseWidgetMode()
  const items = pickQuotas(payload.quotas, filters, 3)

  return (
    <HStack spacing={14} padding={14} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <VStack alignment="leading" spacing={6} frame={{ width: 122, maxHeight: "infinity", alignment: "topLeading" }}>
        <HStack spacing={5} alignment="center">
          <Circle fill={payload.gatewayPaused ? SystemTint.warn : SystemTint.good} frame={{ width: 7, height: 7 }} />
          <Text font={12} fontWeight="semibold" foregroundStyle="secondaryLabel">
            今日实花
          </Text>
        </HStack>
        <Text font={24} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} lineLimit={1} minScaleFactor={0.72} widgetAccentable={true}>
          {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
        </Text>
        {payload.todaySavedUsd > 0 ? (
          <Text font={11} fontWeight="semibold" foregroundStyle={SystemTint.good} monospacedDigit={true} lineLimit={1}>
            {`已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`}
          </Text>
        ) : null}
        <Spacer minLength={0} />
        <Text font={10.5} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {`${formatCount(payload.todayCalls)} 次 · 缓存 ${Math.round(payload.todayCacheRatio * 100)}%`}
        </Text>
        <RefreshChip payload={payload} />
      </VStack>

      <VStack alignment="leading" spacing={8} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
        {items.length > 0 ? (
          items.map((q) => <QuotaLine key={q.key} quota={q} />)
        ) : (
          <Text font={12} foregroundStyle="secondaryLabel">暂无配额数据</Text>
        )}
      </VStack>
    </HStack>
  )
}

function LargeWidget({ payload }: { payload: WidgetSnapshotPayload }) {
  const { filters } = parseWidgetMode()
  const items = pickQuotas(payload.quotas, filters, 5)

  return (
    <VStack alignment="leading" spacing={10} padding={15} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
      <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
        <HStack spacing={6} alignment="center">
          <Circle fill={payload.gatewayPaused ? SystemTint.warn : SystemTint.good} frame={{ width: 7, height: 7 }} />
          <Text font={13} fontWeight="semibold">
            Magpie 看板
          </Text>
        </HStack>
        <Spacer />
        <RefreshChip payload={payload} />
      </HStack>

      <HStack alignment="bottom" spacing={12} frame={{ maxWidth: "infinity" }}>
        <VStack alignment="leading" spacing={2}>
          <Text font={28} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} lineLimit={1} widgetAccentable={true}>
            {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
          </Text>
          <Text font={11} foregroundStyle={payload.todaySavedUsd > 0 ? SystemTint.good : "secondaryLabel"} monospacedDigit={true}>
            {payload.todaySavedUsd > 0
              ? `路由已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)} · ${formatCount(payload.todayCalls)} 次`
              : `${formatCount(payload.todayCalls)} 次调用 · 缓存 ${Math.round(payload.todayCacheRatio * 100)}%`}
          </Text>
        </VStack>
        <Spacer />
        <VStack frame={{ width: 110 }}>
          <MiniPulseBars series={payload.todaySeries} height={32} />
        </VStack>
      </HStack>

      <VStack spacing={9} padding={{ top: 4 }} frame={{ maxWidth: "infinity" }}>
        {items.map((q) => (
          <QuotaLine key={q.key} quota={q} />
        ))}
      </VStack>
    </VStack>
  )
}

function AccessoryCircularWidget({ payload }: { payload: WidgetSnapshotPayload }) {
  const first = payload.quotas[0]
  const hasReal = Boolean(first?.hasRealWindows)
  const pct = hasReal ? Math.round(first.primaryWindow.remainingPercent) : 100
  return (
    <ZStack>
      <AccessoryWidgetBackground />
      <Gauge
        value={Math.min(100, Math.max(0, pct))}
        min={0}
        max={100}
        gaugeStyle="accessoryCircularCapacity"
        label={<Text>{first ? first.name : "Magpie"}</Text>}
        currentValueLabel={
          <Text font={14} fontWeight="bold" fontDesign="rounded" monospacedDigit={true}>
            {hasReal ? `${pct}` : formatCount(payload.todayCalls)}
          </Text>
        }
      />
    </ZStack>
  )
}

function AccessoryRectangularWidget({ payload }: { payload: WidgetSnapshotPayload }) {
  const first = payload.quotas[0]
  const hasReal = Boolean(first?.hasRealWindows)
  const frac = !first ? 0 : hasReal ? Math.min(1, Math.max(0, first.primaryWindow.remainingPercent / 100)) : 1
  const countdown = first && hasReal ? formatCountdownShort(first.primaryWindow.resetSecs, first.primaryWindow.resetsAt) : ""

  return (
    <ZStack>
      <AccessoryWidgetBackground />
      <VStack alignment="leading" spacing={3} padding={{ horizontal: 6, vertical: 4 }} frame={{ maxWidth: "infinity" }}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={12} fontWeight="bold" lineLimit={1}>
            {first ? first.name : "Magpie"}
          </Text>
          <Spacer />
          <Text font={11.5} fontWeight="semibold" monospacedDigit={true} lineLimit={1}>
            {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
          </Text>
        </HStack>
        {first && hasReal ? (
          <Gauge value={frac} min={0} max={1} gaugeStyle="accessoryLinearCapacity" label={<Text>{first.name}</Text>} labelsHidden={true} />
        ) : null}
        <Text font={10.5} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {first
            ? hasReal
              ? `余 ${Math.round(first.primaryWindow.remainingPercent)}%${countdown ? ` · ${countdown}` : ""}`
              : first.balanceText
                ? `余额 ${first.balanceText}`
                : subscriptionStatus(first.until)
            : `${formatCount(payload.todayCalls)} 次调用`}
        </Text>
      </VStack>
    </ZStack>
  )
}

export function WidgetRootView({ payload }: { payload: WidgetSnapshotPayload }) {
  const transparent = isWidgetTransparentContext(payload)
  const family = Widget.family

  if (family === "accessoryInline") {
    const first = pickQuotas(payload.quotas, parseWidgetMode().filters, 1)[0]
    return (
      <Text lineLimit={1}>
        {first
          ? `${first.name} · ${first.hasRealWindows ? `${Math.round(first.primaryWindow.remainingPercent)}%` : first.balanceText || subscriptionStatus(first.until)}`
          : `Magpie · ${formatCount(payload.todayCalls)} 次`}
      </Text>
    )
  }
  if (family === "accessoryCircular") return <AccessoryCircularWidget payload={payload} />
  if (family === "accessoryRectangular") return <AccessoryRectangularWidget payload={payload} />

  const content =
    family === "systemSmall" ? (
      <SmallWidget payload={payload} />
    ) : family === "systemMedium" ? (
      <MediumWidget payload={payload} />
    ) : (
      <LargeWidget payload={payload} />
    )

  const rootBackdrop: DynamicShapeStyle | undefined = transparent
    ? undefined
    : payload.transparentStyle === "frosted"
      ? "ultraThinMaterial"
      : "systemGroupedBackground"

  return (
    <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }} widgetBackground={rootBackdrop}>
      {content}
    </ZStack>
  )
}
