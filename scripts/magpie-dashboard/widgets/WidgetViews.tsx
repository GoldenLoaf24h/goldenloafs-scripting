import {
  AccessoryWidgetBackground,
  Button,
  Capsule,
  Circle,
  Gauge,
  HStack,
  Image,
  RoundedRectangle,
  Spacer,
  Text,
  VStack,
  Widget,
  ZStack,
  type Color,
  type DynamicShapeStyle,
} from "scripting"
import { RefreshMagpieWidgetIntent } from "../app_intents"
import type { NormalizedQuotaCard, WidgetSnapshotPayload } from "../models/types"
import {
  formatClockHHMM,
  formatCount,
  formatCountdownShort,
  formatLatency,
  formatMoney,
  formatTokensCompact,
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
      <HStack
        spacing={3}
        alignment="center"
        padding={{ horizontal: 6, vertical: 2 }}
        background={<Capsule fill={SystemTint.badgeBg} />}
      >
        <Image systemName="arrow.clockwise" font={9} foregroundStyle="secondaryLabel" />
        <Text font={9.5} fontWeight="medium" foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {label}
        </Text>
      </HStack>
    </Button>
  )
}

function WidgetQuotaBar({ fraction, color, height = 4.5 }: { fraction: number; color: Color; height?: number }) {
  const clamped = Math.min(1, Math.max(0.04, Number.isFinite(fraction) ? fraction : 0))
  return (
    <ZStack alignment="leading" frame={{ maxWidth: "infinity", height }}>
      <Capsule fill={SystemTint.track} frame={{ maxWidth: "infinity", height }} />
      <Capsule
        fill={color}
        frame={{ maxWidth: "infinity", height }}
        scaleEffect={{ x: clamped, y: 1, anchor: "leading" }}
      />
    </ZStack>
  )
}

function SmartMiniPulseBars({
  series,
  height = 22,
  barCount = 10,
  positive = false,
}: {
  series: Array<{ label: string; calls: number }>
  height?: number
  barCount?: number
  positive?: boolean
}) {
  const nonEmpty = series.filter((b) => Number(b.calls || 0) > 0)
  const base = nonEmpty.length >= 4 ? series.slice(-barCount) : series.slice(-barCount)
  const padded =
    base.length < barCount
      ? [...Array.from({ length: barCount - base.length }, (_, i) => ({ label: `p-${i}`, calls: 0 })), ...base]
      : base
  const maxVal = Math.max(1, ...padded.map((b) => Number(b.calls || 0)))
  const peakColor = positive ? SystemTint.good : SystemTint.accent

  return (
    <HStack alignment="bottom" spacing={3} frame={{ maxWidth: "infinity", height }}>
      {padded.map((b, idx) => {
        const val = Number(b.calls || 0)
        const ratio = val / maxVal
        const h = val <= 0 ? 3.5 : Math.max(6, Math.round(ratio * height))
        const isPeak = val > 0 && ratio >= 0.68
        const isActive = val > 0
        return (
          <RoundedRectangle
            key={`${b.label}-${idx}`}
            cornerRadius={2}
            style="continuous"
            fill={isPeak ? peakColor : isActive ? SystemTint.accent : SystemTint.track}
            opacity={isPeak ? 1 : isActive ? 0.48 : 0.45}
            frame={{ maxWidth: "infinity", height: h }}
            widgetAccentable={isPeak}
          />
        )
      })}
    </HStack>
  )
}

function QuotaLine({ quota }: { quota: NormalizedQuotaCard }) {
  const win = quota.primaryWindow
  const pct = Math.round(win.remainingPercent)
  const color = quotaHealthColor(pct, quota.isExhausted)
  const cd = quota.hasRealWindows ? formatCountdownShort(win.resetSecs, win.resetsAt) : ""
  return (
    <VStack spacing={3.5} frame={{ maxWidth: "infinity" }}>
      <HStack spacing={6} alignment="center" frame={{ maxWidth: "infinity" }}>
        <ProviderIcon id={quota.provider} icon={quota.icon} name={quota.name} size={17} />
        <Text font={11.5} fontWeight="semibold" lineLimit={1}>
          {quota.name}
        </Text>
        <Spacer />
        {cd ? (
          <Text font={9.5} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
            {cd}
          </Text>
        ) : null}
        <Text font={11.5} fontWeight="bold" fontDesign="rounded" foregroundStyle={color} monospacedDigit={true} lineLimit={1} widgetAccentable={true}>
          {quota.hasRealWindows ? `${pct}%` : quota.balanceText || quota.plan || "—"}
        </Text>
      </HStack>
      {quota.hasRealWindows ? (
        <WidgetQuotaBar fraction={win.remainingPercent / 100} color={color} height={4} />
      ) : null}
    </VStack>
  )
}

function SmallWidget({ payload }: { payload: WidgetSnapshotPayload }) {
  const { mode, filters } = parseWidgetMode()
  const top = pickQuotas(payload.quotas, filters, 1)[0]
  const showQuota = mode === "quota" || (filters.length > 0 && Boolean(top))
  const totalTokens = Number(payload.todayTotalTokens || 0)
  const tokenText = totalTokens > 0 ? formatTokensCompact(totalTokens) : `${formatCount(payload.todayCalls)}次`
  const costText = formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)
  const currencyIcon = payload.currency === "USD" ? "dollarsign.circle.fill" : "yensign.circle.fill"

  if (showQuota && top) {
    const pct = Math.round(top.primaryWindow.remainingPercent)
    const color = quotaHealthColor(pct, top.isExhausted)
    const cd = top.hasRealWindows
      ? formatCountdownShort(top.primaryWindow.resetSecs, top.primaryWindow.resetsAt) || top.primaryWindow.displayName
      : subscriptionStatus(top.until)

    return (
      <VStack alignment="leading" spacing={6} padding={13} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <ProviderIcon id={top.provider} icon={top.icon} name={top.name} size={20} />
          <Spacer />
          <RefreshChip payload={payload} />
        </HStack>
        <VStack alignment="leading" spacing={2}>
          <Text font={11.5} fontWeight="semibold" foregroundStyle="secondaryLabel" lineLimit={1}>
            {top.name}
          </Text>
          <Text font={27} fontWeight="bold" fontDesign="rounded" foregroundStyle={color} monospacedDigit={true} lineLimit={1} widgetAccentable={true}>
            {top.hasRealWindows ? `${pct}%` : top.balanceText || top.plan || "—"}
          </Text>
        </VStack>
        {top.hasRealWindows ? (
          <WidgetQuotaBar fraction={pct / 100} color={color} height={5} />
        ) : null}
        <Spacer minLength={0} />
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={9.5} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
            {cd}
          </Text>
          <Spacer />
          <Text font={9.5} fontWeight="semibold" foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
            {totalTokens > 0 ? tokenText : costText}
          </Text>
        </HStack>
      </VStack>
    )
  }

  const cachePct = Math.round(payload.todayCacheRatio * 100)
  const cacheColor = cachePct >= 75 ? SystemTint.good : cachePct >= 45 ? SystemTint.accent : SystemTint.warn
  const hasIo = Boolean(payload.todayInputTokens || payload.todayOutputTokens)

  return (
    <VStack alignment="leading" spacing={4.5} padding={12} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
      <HStack alignment="center" spacing={4} frame={{ maxWidth: "infinity" }}>
        <Circle fill={payload.gatewayPaused ? SystemTint.warn : SystemTint.good} frame={{ width: 6.5, height: 6.5 }} />
        <Text font={11} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
          {payload.activeRequests > 0 ? `${payload.activeRequests} 并发` : "今日 Token"}
        </Text>
        <Spacer />
        <RefreshChip payload={payload} />
      </HStack>

      <VStack alignment="leading" spacing={2}>
        <Text font={23} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} lineLimit={1} minScaleFactor={0.72} widgetAccentable={true}>
          {tokenText}
        </Text>
        {hasIo ? (
          <HStack
            spacing={3}
            alignment="center"
            padding={{ horizontal: 6, vertical: 1.5 }}
            background={<Capsule fill={SystemTint.accent} opacity={0.14} />}
          >
            <Image systemName="bolt.fill" font={8} foregroundStyle={SystemTint.accent} />
            <Text font={9} fontWeight="semibold" foregroundStyle={SystemTint.accent} monospacedDigit={true} lineLimit={1} minScaleFactor={0.8}>
              {`入 ${formatTokensCompact(payload.todayInputTokens || 0)} · 出 ${formatTokensCompact(payload.todayOutputTokens || 0)}`}
            </Text>
          </HStack>
        ) : payload.todaySavedUsd > 0 ? (
          <HStack
            spacing={3}
            alignment="center"
            padding={{ horizontal: 6, vertical: 1.5 }}
            background={<Capsule fill={SystemTint.good} opacity={0.14} />}
          >
            <Image systemName="sparkles" font={8} foregroundStyle={SystemTint.good} />
            <Text font={9.5} fontWeight="semibold" foregroundStyle={SystemTint.good} monospacedDigit={true} lineLimit={1}>
              {`已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`}
            </Text>
          </HStack>
        ) : null}
      </VStack>

      <Spacer minLength={0} />

      <SmartMiniPulseBars series={payload.todaySeries} height={17} barCount={10} positive={payload.todaySavedUsd > 0} />

      {/* 底部核心双指标：今日费用 + 缓存率 */}
      <HStack
        alignment="center"
        spacing={6}
        padding={{ horizontal: 6, vertical: 3.5 }}
        frame={{ maxWidth: "infinity" }}
        background={<RoundedRectangle cornerRadius={8} style="continuous" fill={SystemTint.badgeBg} opacity={0.55} />}
      >
        <HStack spacing={2.5} alignment="center">
          <Image systemName={currencyIcon} font={8} foregroundStyle={payload.todaySavedUsd > 0 ? SystemTint.good : SystemTint.accent} />
          <Text font={9.5} fontWeight="bold" fontDesign="rounded" foregroundStyle="label" monospacedDigit={true} lineLimit={1} minScaleFactor={0.8}>
            {costText}
          </Text>
        </HStack>
        <Spacer />
        <HStack spacing={2.5} alignment="center">
          <Image systemName="memorychip" font={8} foregroundStyle={cacheColor} />
          <Text font={9.5} fontWeight="bold" fontDesign="rounded" foregroundStyle={cacheColor} monospacedDigit={true} lineLimit={1}>
            {`${cachePct}%`}
          </Text>
        </HStack>
      </HStack>
    </VStack>
  )
}

function MediumWidget({ payload }: { payload: WidgetSnapshotPayload }) {
  const { filters } = parseWidgetMode()
  const items = pickQuotas(payload.quotas, filters, 3)
  const cachePct = Math.round(payload.todayCacheRatio * 100)
  const totalTokens = Number(payload.todayTotalTokens || 0)
  const tokenText = totalTokens > 0 ? formatTokensCompact(totalTokens) : `${formatCount(payload.todayCalls)}次`
  const costText = formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)
  const currencyIcon = payload.currency === "USD" ? "dollarsign.circle.fill" : "yensign.circle.fill"
  const cacheColor = cachePct >= 75 ? SystemTint.good : cachePct >= 45 ? SystemTint.accent : SystemTint.warn
  const hasIo = Boolean(payload.todayInputTokens || payload.todayOutputTokens)

  return (
    <HStack spacing={13} padding={13} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <VStack alignment="leading" spacing={4.5} frame={{ width: 136, maxHeight: "infinity", alignment: "topLeading" }}>
        <HStack spacing={5} alignment="center" frame={{ maxWidth: "infinity" }}>
          <Circle fill={payload.gatewayPaused ? SystemTint.warn : SystemTint.good} frame={{ width: 6.5, height: 6.5 }} />
          <Text font={11} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
            {payload.activeRequests > 0 ? `${payload.activeRequests} 并发` : "今日 Token"}
          </Text>
          <Spacer />
          <RefreshChip payload={payload} />
        </HStack>

        <Text font={22} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} lineLimit={1} minScaleFactor={0.72} widgetAccentable={true}>
          {tokenText}
        </Text>

        {hasIo ? (
          <HStack
            spacing={3}
            alignment="center"
            padding={{ horizontal: 6, vertical: 1.5 }}
            background={<Capsule fill={SystemTint.accent} opacity={0.14} />}
          >
            <Image systemName="bolt.fill" font={8} foregroundStyle={SystemTint.accent} />
            <Text font={9} fontWeight="semibold" foregroundStyle={SystemTint.accent} monospacedDigit={true} lineLimit={1} minScaleFactor={0.78}>
              {`入 ${formatTokensCompact(payload.todayInputTokens || 0)} · 出 ${formatTokensCompact(payload.todayOutputTokens || 0)}`}
            </Text>
          </HStack>
        ) : payload.todaySavedUsd > 0 ? (
          <HStack
            spacing={3}
            alignment="center"
            padding={{ horizontal: 6, vertical: 1.5 }}
            background={<Capsule fill={SystemTint.good} opacity={0.14} />}
          >
            <Image systemName="sparkles" font={8} foregroundStyle={SystemTint.good} />
            <Text font={9.5} fontWeight="semibold" foregroundStyle={SystemTint.good} monospacedDigit={true} lineLimit={1}>
              {`已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`}
            </Text>
          </HStack>
        ) : null}

        <SmartMiniPulseBars series={payload.todaySeries} height={15} barCount={9} positive={payload.todaySavedUsd > 0} />

        <Spacer minLength={0} />

        {/* 今日费用 + 缓存率 紧凑玻璃条 */}
        <HStack
          alignment="center"
          spacing={4}
          padding={{ horizontal: 6, vertical: 3.5 }}
          frame={{ maxWidth: "infinity" }}
          background={<RoundedRectangle cornerRadius={8} style="continuous" fill={SystemTint.badgeBg} opacity={0.55} />}
        >
          <HStack spacing={2.5} alignment="center">
            <Image systemName={currencyIcon} font={8} foregroundStyle={payload.todaySavedUsd > 0 ? SystemTint.good : SystemTint.accent} />
            <Text font={9.5} fontWeight="bold" fontDesign="rounded" foregroundStyle="label" monospacedDigit={true} lineLimit={1} minScaleFactor={0.8}>
              {costText}
            </Text>
          </HStack>
          <Spacer />
          <HStack spacing={2.5} alignment="center">
            <Image systemName="memorychip" font={8} foregroundStyle={cacheColor} />
            <Text font={9.5} fontWeight="bold" fontDesign="rounded" foregroundStyle={cacheColor} monospacedDigit={true} lineLimit={1}>
              {`${cachePct}%`}
            </Text>
          </HStack>
        </HStack>
      </VStack>

      <VStack alignment="leading" spacing={7} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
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
  const items = pickQuotas(payload.quotas, filters, 4)
  const cachePct = Math.round(payload.todayCacheRatio * 100)
  const totalTokens = Number(payload.todayTotalTokens || 0)
  const tokenText = totalTokens > 0 ? formatTokensCompact(totalTokens) : `${formatCount(payload.todayCalls)}次`
  const costText = formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)
  const cacheColor = cachePct >= 75 ? SystemTint.good : cachePct >= 45 ? SystemTint.accent : SystemTint.warn
  const hasIo = Boolean(payload.todayInputTokens || payload.todayOutputTokens)

  return (
    <VStack alignment="leading" spacing={8} padding={14} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
      <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
        <HStack spacing={6} alignment="center">
          <Circle fill={payload.gatewayPaused ? SystemTint.warn : SystemTint.good} frame={{ width: 7, height: 7 }} />
          <Text font={13} fontWeight="semibold">
            Magpie 看板
          </Text>
          {payload.cooldownCount > 0 ? (
            <Text
              font={9.5}
              fontWeight="semibold"
              foregroundStyle={SystemTint.warn}
              padding={{ horizontal: 6, vertical: 2 }}
              background={<Capsule fill={SystemTint.warn} opacity={0.14} />}
            >
              {`${payload.cooldownCount} 冷却`}
            </Text>
          ) : null}
        </HStack>
        <Spacer />
        <RefreshChip payload={payload} />
      </HStack>

      <HStack alignment="bottom" spacing={12} frame={{ maxWidth: "infinity" }}>
        <VStack alignment="leading" spacing={3}>
          <Text font={10} foregroundStyle="secondaryLabel">
            今日消耗 Token
          </Text>
          <Text font={26} fontWeight="bold" fontDesign="rounded" monospacedDigit={true} lineLimit={1} widgetAccentable={true}>
            {tokenText}
          </Text>
          {hasIo ? (
            <HStack
              spacing={3}
              alignment="center"
              padding={{ horizontal: 6, vertical: 1.5 }}
              background={<Capsule fill={SystemTint.accent} opacity={0.14} />}
            >
              <Image systemName="bolt.fill" font={8.5} foregroundStyle={SystemTint.accent} />
              <Text font={10} fontWeight="semibold" foregroundStyle={SystemTint.accent} monospacedDigit={true} lineLimit={1}>
                {`入 ${formatTokensCompact(payload.todayInputTokens || 0)} · 出 ${formatTokensCompact(payload.todayOutputTokens || 0)}`}
              </Text>
            </HStack>
          ) : payload.todaySavedUsd > 0 ? (
            <HStack
              spacing={3}
              alignment="center"
              padding={{ horizontal: 6, vertical: 1.5 }}
              background={<Capsule fill={SystemTint.good} opacity={0.14} />}
            >
              <Image systemName="sparkles" font={8.5} foregroundStyle={SystemTint.good} />
              <Text font={10} fontWeight="semibold" foregroundStyle={SystemTint.good} monospacedDigit={true} lineLimit={1}>
                {`已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`}
              </Text>
            </HStack>
          ) : null}
        </VStack>
        <Spacer />
        <VStack frame={{ width: 112 }}>
          <SmartMiniPulseBars series={payload.todaySeries} height={30} barCount={12} positive={payload.todaySavedUsd > 0} />
        </VStack>
      </HStack>

      {/* 三联核心指标带：今日费用 · 缓存率 · 调用与首字 */}
      <HStack
        alignment="center"
        spacing={6}
        padding={{ horizontal: 8, vertical: 6 }}
        frame={{ maxWidth: "infinity" }}
        background={<RoundedRectangle cornerRadius={10} style="continuous" fill={SystemTint.badgeBg} opacity={0.55} />}
      >
        <VStack alignment="center" spacing={1.5} frame={{ maxWidth: "infinity" }}>
          <Text font={9} foregroundStyle="secondaryLabel">今日费用</Text>
          <Text font={12.5} fontWeight="bold" fontDesign="rounded" foregroundStyle="label" monospacedDigit={true} lineLimit={1} minScaleFactor={0.8}>
            {costText}
          </Text>
        </VStack>
        <VStack alignment="center" spacing={1.5} frame={{ maxWidth: "infinity" }}>
          <Text font={9} foregroundStyle="secondaryLabel">缓存率</Text>
          <Text font={12.5} fontWeight="bold" fontDesign="rounded" foregroundStyle={cacheColor} monospacedDigit={true} lineLimit={1}>
            {`${cachePct}%`}
          </Text>
        </VStack>
        <VStack alignment="center" spacing={1.5} frame={{ maxWidth: "infinity" }}>
          <Text font={9} foregroundStyle="secondaryLabel">调用 · 首字</Text>
          <Text font={11.5} fontWeight="semibold" fontDesign="rounded" foregroundStyle="label" monospacedDigit={true} lineLimit={1}>
            {`${formatCount(payload.todayCalls)} · ${formatLatency(payload.todayAvgTtftMs)}`}
          </Text>
        </VStack>
      </HStack>

      <VStack spacing={7.5} padding={{ top: 2 }} frame={{ maxWidth: "infinity" }}>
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
  const totalTokens = Number(payload.todayTotalTokens || 0)
  const tokenText = totalTokens > 0 ? formatTokensCompact(totalTokens) : `${formatCount(payload.todayCalls)}次`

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
            {tokenText}
          </Text>
        </HStack>
        {first && hasReal ? (
          <Gauge value={frac} min={0} max={1} gaugeStyle="accessoryLinearCapacity" label={<Text>{first.name}</Text>} labelsHidden={true} />
        ) : null}
        <Text font={10} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {`${formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)} · 缓${Math.round(payload.todayCacheRatio * 100)}%${first && hasReal ? ` · 余${Math.round(first.primaryWindow.remainingPercent)}%` : ""}`}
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
