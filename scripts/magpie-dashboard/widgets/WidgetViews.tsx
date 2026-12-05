import {
  AccessoryWidgetBackground,
  Button,
  Capsule,
  Circle,
  Gauge,
  HStack,
  Image,
  Rectangle,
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
  formatCountdownShort,
  formatCount,
  formatLatency,
  formatMoney,
  maskIdentity,
} from "../utils/format"
import {
  getTheme,
  providerSymbol,
  quotaHealthColor,
  type ThemePalette,
} from "../utils/theme"

function isWidgetTransparentContext(payload: WidgetSnapshotPayload): boolean {
  try {
    if (Widget.isTransparentMode || Widget.isBlurMode || Widget.isTransparentBackground) {
      return true
    }
  } catch {}
  return payload.transparentStyle === "clear"
}

function parseWidgetMode(): { mode: "auto" | "spend" | "quota" | "overview"; filters: string[] } {
  const raw = (Widget.parameter || "").trim()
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

function WidgetRing(props: {
  fraction: number
  size: number
  lineWidth: number
  color: DynamicShapeStyle
  trackColor: DynamicShapeStyle
  centerText: string
  subText?: string
  primaryInk: DynamicShapeStyle
  mutedInk: DynamicShapeStyle
}) {
  const frac = Math.min(1, Math.max(0, Number.isFinite(props.fraction) ? props.fraction : 0))
  const centerFont = props.size >= 70 ? 20 : props.size >= 44 ? 13 : 11
  return (
    <ZStack alignment="center" frame={{ width: props.size, height: props.size }}>
      <Circle
        stroke={{
          shapeStyle: props.trackColor,
          strokeStyle: { lineWidth: props.lineWidth, lineCap: "round" },
        }}
        frame={{ width: props.size, height: props.size }}
      />
      {frac > 0.005 ? (
        <Circle
          trim={{ from: 0, to: frac }}
          stroke={{
            shapeStyle: props.color,
            strokeStyle: { lineWidth: props.lineWidth, lineCap: "round" },
          }}
          rotationEffect={-90}
          frame={{ width: props.size, height: props.size }}
          widgetAccentable={true}
        />
      ) : null}
      <VStack alignment="center" spacing={1}>
        <Text
          font={centerFont}
          fontWeight="bold"
          fontDesign="rounded"
          foregroundStyle={props.primaryInk}
          monospacedDigit={true}
          minScaleFactor={0.72}
          allowsTightening={true}
          lineLimit={1}
          widgetAccentable={true}
        >
          {props.centerText}
        </Text>
        {props.subText ? (
          <Text
            font={9.5}
            fontWeight="medium"
            foregroundStyle={props.mutedInk}
            minScaleFactor={0.82}
            allowsTightening={true}
            lineLimit={1}
          >
            {props.subText}
          </Text>
        ) : null}
      </VStack>
    </ZStack>
  )
}

function RefreshChip(props: { payload: WidgetSnapshotPayload; theme: ThemePalette }) {
  const label = props.payload.isRefreshing ? "刷新中" : formatClockHHMM(props.payload.fetchedAt)
  return (
    <Button
      intent={RefreshMagpieWidgetIntent(undefined)}
      buttonStyle="plain"
      fixedSize={{ horizontal: true, vertical: false }}
      layoutPriority={1}
    >
      <HStack spacing={3} alignment="center">
        <Image
          systemName="arrow.clockwise"
          font={10}
          foregroundStyle={props.payload.isRefreshing ? props.theme.accent : props.theme.inkMuted}
        />
        <Text
          font={10.5}
          fontWeight="medium"
          foregroundStyle={props.payload.isRefreshing ? props.theme.accent : props.theme.inkMuted}
          monospacedDigit={true}
          lineLimit={1}
        >
          {label}
        </Text>
      </HStack>
    </Button>
  )
}

function MiniRhythmBars(props: {
  series: Array<{ label: string; calls: number }>
  theme: ThemePalette
  height?: number
}) {
  const height = props.height ?? 34
  const slice = props.series.slice(-12)
  const padded =
    slice.length < 12
      ? [
          ...Array.from({ length: 12 - slice.length }, (_, i) => ({ label: `p-${i}`, calls: 0 })),
          ...slice,
        ]
      : slice
  const maxVal = Math.max(1, ...padded.map((b) => Number(b.calls || 0)))

  return (
    <HStack alignment="bottom" spacing={4} frame={{ maxWidth: "infinity", height }}>
      {padded.map((b, idx) => {
        const ratio = Number(b.calls || 0) / maxVal
        const barH = Math.max(4, Math.round(ratio * height))
        const isPeak = ratio >= 0.72
        return (
          <RoundedRectangle
            key={`${b.label}-${idx}`}
            cornerRadius={3}
            style="continuous"
            fill={isPeak ? props.theme.accent : props.theme.accentSoft}
            frame={{ maxWidth: "infinity", height: barH }}
            widgetAccentable={isPeak}
          />
        )
      })}
    </HStack>
  )
}

function QuotaCompactRow(props: {
  key?: string
  quota: NormalizedQuotaCard
  theme: ThemePalette
  privacyMask: boolean
  showRing?: boolean
}) {
  const { quota, theme } = props
  const primary = quota.primaryWindow
  const isBalanceCard = !quota.hasRealWindows && Boolean(quota.balanceText)
  const isSubscriptionOnly = !quota.hasRealWindows && !quota.balanceText
  const color = isBalanceCard
    ? theme.accent
    : isSubscriptionOnly
    ? theme.sage
    : quotaHealthColor(primary.remainingPercent, quota.isExhausted, theme)
  const countdown = quota.hasRealWindows
    ? formatCountdownShort(primary.resetSecs, primary.resetsAt)
    : ""

  return (
    <HStack alignment="center" spacing={9} frame={{ maxWidth: "infinity" }}>
      {props.showRing ? (
        quota.hasRealWindows ? (
          <WidgetRing
            fraction={primary.remainingPercent / 100}
            size={34}
            lineWidth={3.6}
            color={color}
            trackColor={theme.track}
            centerText={`${Math.round(primary.remainingPercent)}`}
            primaryInk={theme.inkPrimary}
            mutedInk={theme.inkMuted}
          />
        ) : (
          <ZStack
            alignment="center"
            frame={{ width: 34, height: 34 }}
            background={<Circle fill={isBalanceCard ? theme.accentSoft : theme.sageSoft} />}
          >
            <Image
              systemName={isBalanceCard ? "creditcard.fill" : providerSymbol(quota.provider)}
              font={13}
              foregroundStyle={color}
              widgetAccentable={true}
            />
          </ZStack>
        )
      ) : (
        <Image systemName={providerSymbol(quota.provider)} font={13} foregroundStyle={color} />
      )}

      <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity" }}>
        <HStack alignment="center" spacing={5} frame={{ maxWidth: "infinity" }}>
          <Text
            font={12.5}
            fontWeight="semibold"
            foregroundStyle={theme.inkPrimary}
            lineLimit={1}
          >
            {quota.name}
          </Text>
          {quota.plan ? (
            <Text font={10.5} foregroundStyle={theme.inkMuted} lineLimit={1}>
              {quota.plan}
            </Text>
          ) : null}
          <Spacer />
          {countdown ? (
            <Text
              font={10.5}
              foregroundStyle={theme.inkMuted}
              monospacedDigit={true}
              lineLimit={1}
              fixedSize={{ horizontal: true, vertical: false }}
            >
              {countdown}
            </Text>
          ) : null}
          <Text
            font={12}
            fontWeight="bold"
            foregroundStyle={color}
            monospacedDigit={true}
            minScaleFactor={0.8}
            allowsTightening={true}
            lineLimit={1}
            fixedSize={{ horizontal: true, vertical: false }}
            layoutPriority={1}
            widgetAccentable={true}
          >
            {isBalanceCard
              ? quota.balanceText || "按量余额"
              : isSubscriptionOnly
              ? "有效"
              : `${Math.round(primary.remainingPercent)}%`}
          </Text>
        </HStack>
        {quota.hasRealWindows ? (
          <Gauge
            value={Math.min(1, Math.max(0, primary.remainingPercent / 100))}
            min={0}
            max={1}
            gaugeStyle="linearCapacity"
            tint={color}
            label={<Text>{quota.name}</Text>}
            labelsHidden={true}
          />
        ) : (
          <Text font={10.5} foregroundStyle={theme.inkMuted} monospacedDigit={true} lineLimit={1}>
            {isBalanceCard
              ? "按量扣减 · 无固定重置窗"
              : quota.until
              ? `套餐有效期至 ${quota.until.slice(0, 10)}`
              : maskIdentity(quota.user, props.privacyMask) || "套餐生效中"}
          </Text>
        )}
      </VStack>
    </HStack>
  )
}

function SmallWidget(props: { payload: WidgetSnapshotPayload; theme: ThemePalette }) {
  const { payload, theme } = props
  const { mode, filters } = parseWidgetMode()
  const picked = pickQuotas(payload.quotas, filters, 1)[0]
  const showSpend = mode === "spend" || !picked
  const pulseColor = payload.gatewayPaused
    ? theme.amber
    : payload.activeRequests > 0
    ? theme.sage
    : theme.accent

  if (showSpend) {
    return (
      <VStack alignment="leading" spacing={8} padding={14} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <HStack alignment="center" spacing={5} frame={{ maxWidth: "infinity" }}>
          <Circle fill={pulseColor} frame={{ width: 7, height: 7 }} />
          <Text font={12} fontWeight="semibold" foregroundStyle={theme.inkSecondary} lineLimit={1}>
            {payload.gatewayPaused ? "网关暂停" : "今日实花"}
          </Text>
          <Spacer />
          <RefreshChip payload={payload} theme={theme} />
        </HStack>

        <Spacer />

        <VStack alignment="leading" spacing={4}>
          <Text
            font={26}
            fontWeight="bold"
            fontDesign="rounded"
            foregroundStyle={theme.inkPrimary}
            monospacedDigit={true}
            minScaleFactor={0.76}
            allowsTightening={true}
            lineLimit={1}
            widgetAccentable={true}
          >
            {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
          </Text>
          {payload.todaySavedUsd > 0.01 ? (
            <Text
              font={11}
              fontWeight="semibold"
              foregroundStyle={theme.sage}
              monospacedDigit={true}
              lineLimit={1}
            >
              {`路由已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`}
            </Text>
          ) : null}
        </VStack>

        <Spacer />

        <Text
          font={11}
          foregroundStyle={theme.inkMuted}
          monospacedDigit={true}
          minScaleFactor={0.85}
          allowsTightening={true}
          lineLimit={1}
        >
          {`${formatCount(payload.todayCalls)}次 · 缓存${Math.round(payload.todayCacheRatio * 100)}%`}
        </Text>
      </VStack>
    )
  }

  const primary = picked.primaryWindow
  const isBalanceCard = !picked.hasRealWindows && Boolean(picked.balanceText)
  const isSubscriptionOnly = !picked.hasRealWindows && !picked.balanceText
  const ringColor = isBalanceCard
    ? theme.accent
    : isSubscriptionOnly
    ? theme.sage
    : quotaHealthColor(primary.remainingPercent, picked.isExhausted, theme)
  const countdown = picked.hasRealWindows
    ? formatCountdownShort(primary.resetSecs, primary.resetsAt)
    : ""

  return (
    <VStack alignment="center" spacing={6} padding={13} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <HStack alignment="center" spacing={5} frame={{ maxWidth: "infinity" }}>
        <Image systemName={providerSymbol(picked.provider)} font={12} foregroundStyle={ringColor} />
        <Text font={13} fontWeight="semibold" foregroundStyle={theme.inkPrimary} lineLimit={1}>
          {picked.name}
        </Text>
        <Spacer />
        <Circle fill={pulseColor} frame={{ width: 6, height: 6 }} />
      </HStack>

      <Spacer />

      {isBalanceCard ? (
        <VStack alignment="center" spacing={3} frame={{ maxWidth: "infinity" }}>
          <Text
            font={24}
            fontWeight="bold"
            fontDesign="rounded"
            foregroundStyle={theme.inkPrimary}
            monospacedDigit={true}
            minScaleFactor={0.72}
            allowsTightening={true}
            lineLimit={1}
            widgetAccentable={true}
          >
            {picked.balanceText || "按量余额"}
          </Text>
          <Text font={10.5} fontWeight="medium" foregroundStyle={theme.inkMuted} lineLimit={1}>
            可用余额
          </Text>
        </VStack>
      ) : (
        <WidgetRing
          fraction={isSubscriptionOnly ? 1 : primary.remainingPercent / 100}
          size={78}
          lineWidth={7}
          color={ringColor}
          trackColor={theme.track}
          centerText={isSubscriptionOnly ? "有效" : `${Math.round(primary.remainingPercent)}%`}
          subText={isSubscriptionOnly ? (picked.plan || "套餐生效") : primary.displayName}
          primaryInk={theme.inkPrimary}
          mutedInk={theme.inkMuted}
        />
      )}

      <Spacer />

      <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
        <Text font={10.5} foregroundStyle={theme.inkMuted} monospacedDigit={true} lineLimit={1}>
          {countdown
            ? `${countdown} 回满`
            : isBalanceCard
            ? "按量扣减"
            : picked.until
            ? `至 ${picked.until.slice(0, 10)}`
            : maskIdentity(picked.user, payload.privacyMask) || "长期有效"}
        </Text>
        <Spacer />
        <RefreshChip payload={payload} theme={theme} />
      </HStack>
    </VStack>
  )
}

function MediumWidget(props: { payload: WidgetSnapshotPayload; theme: ThemePalette }) {
  const { payload, theme } = props
  const { mode, filters } = parseWidgetMode()
  const topQuotas = pickQuotas(payload.quotas, filters, 3)
  const pulseColor = payload.gatewayPaused
    ? theme.amber
    : payload.activeRequests > 0
    ? theme.sage
    : theme.accent

  if (mode === "spend" || mode === "overview" || topQuotas.length === 0) {
    return (
      <VStack alignment="leading" spacing={10} padding={15} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
        <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
          <Circle fill={pulseColor} frame={{ width: 7, height: 7 }} />
          <Text font={13} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
            Magpie
          </Text>
          {payload.todaySavedUsd > 0.01 ? (
            <Text
              font={10.5}
              fontWeight="semibold"
              foregroundStyle={theme.sage}
              monospacedDigit={true}
              padding={{ horizontal: 7, vertical: 2 }}
              background={<Capsule fill={theme.sageSoft} />}
              lineLimit={1}
              fixedSize={{ horizontal: true, vertical: false }}
            >
              {`已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`}
            </Text>
          ) : null}
          <Spacer />
          <RefreshChip payload={payload} theme={theme} />
        </HStack>

        <HStack alignment="bottom" spacing={14} frame={{ maxWidth: "infinity" }}>
          <VStack alignment="leading" spacing={3}>
            <Text
              font={26}
              fontWeight="bold"
              fontDesign="rounded"
              foregroundStyle={theme.inkPrimary}
              monospacedDigit={true}
              minScaleFactor={0.76}
              allowsTightening={true}
              lineLimit={1}
              widgetAccentable={true}
            >
              {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
            </Text>
            <Text
              font={11}
              foregroundStyle={theme.inkMuted}
              monospacedDigit={true}
              minScaleFactor={0.84}
              allowsTightening={true}
              lineLimit={1}
            >
              {`${formatCount(payload.todayCalls)}次 · 缓存${Math.round(payload.todayCacheRatio * 100)}% · ${formatLatency(payload.todayAvgTtftMs)}`}
            </Text>
          </VStack>
          <Spacer />
          <VStack frame={{ width: 126 }}>
            <MiniRhythmBars series={payload.todaySeries} theme={theme} height={42} />
          </VStack>
        </HStack>
      </VStack>
    )
  }

  return (
    <VStack alignment="leading" spacing={9} padding={14} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
        <Circle fill={pulseColor} frame={{ width: 7, height: 7 }} />
        <Text font={13} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
          Magpie
        </Text>
        <Text
          font={12}
          fontWeight="semibold"
          foregroundStyle={theme.inkSecondary}
          monospacedDigit={true}
          lineLimit={1}
        >
          {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
        </Text>
        {payload.todaySavedUsd > 0.01 ? (
          <Text
            font={11}
            fontWeight="semibold"
            foregroundStyle={theme.sage}
            monospacedDigit={true}
            lineLimit={1}
          >
            {`省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`}
          </Text>
        ) : null}
        <Spacer />
        <RefreshChip payload={payload} theme={theme} />
      </HStack>

      <VStack alignment="leading" spacing={8} frame={{ maxWidth: "infinity" }}>
        {topQuotas.map((q) => (
          <QuotaCompactRow
            key={q.key}
            quota={q}
            theme={theme}
            privacyMask={payload.privacyMask}
            showRing={false}
          />
        ))}
      </VStack>
    </VStack>
  )
}

function LargeWidget(props: { payload: WidgetSnapshotPayload; theme: ThemePalette }) {
  const { payload, theme } = props
  const { filters } = parseWidgetMode()
  const topQuotas = pickQuotas(payload.quotas, filters, 4)
  const pulseColor = payload.gatewayPaused
    ? theme.amber
    : payload.activeRequests > 0
    ? theme.sage
    : theme.accent

  return (
    <VStack alignment="leading" spacing={11} padding={16} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      {/* 顶部标题与刷新 */}
      <HStack alignment="center" spacing={6} frame={{ maxWidth: "infinity" }}>
        <Circle fill={pulseColor} frame={{ width: 7.5, height: 7.5 }} />
        <Text font={14} fontWeight="semibold" foregroundStyle={theme.inkPrimary}>
          Magpie 指挥台
        </Text>
        {payload.cooldownCount > 0 ? (
          <Text
            font={10.5}
            fontWeight="semibold"
            foregroundStyle={theme.amber}
            monospacedDigit={true}
            padding={{ horizontal: 6, vertical: 2 }}
            background={<Capsule fill={theme.amberSoft} />}
            lineLimit={1}
            fixedSize={{ horizontal: true, vertical: false }}
          >
            {`${payload.cooldownCount} 冷却`}
          </Text>
        ) : null}
        <Spacer />
        <RefreshChip payload={payload} theme={theme} />
      </HStack>

      {/* 今日花费 + 12 柱安静节奏 */}
      <HStack alignment="bottom" spacing={12} frame={{ maxWidth: "infinity" }}>
        <VStack alignment="leading" spacing={3}>
          <Text
            font={26}
            fontWeight="bold"
            fontDesign="rounded"
            foregroundStyle={theme.inkPrimary}
            monospacedDigit={true}
            minScaleFactor={0.76}
            allowsTightening={true}
            lineLimit={1}
            widgetAccentable={true}
          >
            {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
          </Text>
          <Text
            font={11.5}
            foregroundStyle={theme.sage}
            fontWeight="semibold"
            monospacedDigit={true}
            lineLimit={1}
          >
            {payload.todaySavedUsd > 0.01
              ? `路由已省 ${formatMoney(payload.todaySavedUsd, payload.currency, payload.fxRate)}`
              : `${formatCount(payload.todayCalls)} 次调用`}
          </Text>
          <Text
            font={11}
            foregroundStyle={theme.inkMuted}
            monospacedDigit={true}
            minScaleFactor={0.84}
            allowsTightening={true}
            lineLimit={1}
          >
            {`缓存 ${Math.round(payload.todayCacheRatio * 100)}% · 首字 ${formatLatency(payload.todayAvgTtftMs)}`}
          </Text>
        </VStack>
        <Spacer />
        <VStack frame={{ width: 132 }}>
          <MiniRhythmBars series={payload.todaySeries} theme={theme} height={46} />
        </VStack>
      </HStack>

      <Rectangle fill={theme.hairline} frame={{ maxWidth: "infinity", height: 0.6 }} />

      {/* 重点订阅额度列表 */}
      <VStack alignment="leading" spacing={10} frame={{ maxWidth: "infinity" }}>
        {topQuotas.length === 0 ? (
          <Text font={12.5} foregroundStyle={theme.inkMuted}>
            暂无订阅额度数据，打开 App 同步后即可显示。
          </Text>
        ) : (
          topQuotas.map((q) => (
            <QuotaCompactRow
              key={q.key}
              quota={q}
              theme={theme}
              privacyMask={payload.privacyMask}
              showRing={true}
            />
          ))
        )}
      </VStack>

      <Spacer />
    </VStack>
  )
}

function AccessoryCircularWidget(props: { payload: WidgetSnapshotPayload; theme: ThemePalette }) {
  const first = props.payload.quotas[0]
  const hasReal = Boolean(first?.hasRealWindows)
  const frac = !first ? 0 : hasReal ? Math.min(1, Math.max(0, first.primaryWindow.remainingPercent / 100)) : 1
  return (
    <ZStack>
      <AccessoryWidgetBackground />
      <Gauge
        value={frac}
        min={0}
        max={1}
        gaugeStyle="accessoryCircularCapacity"
        label={<Text font={9}>{first ? first.name.slice(0, 4) : "Magpie"}</Text>}
        currentValueLabel={
          <Text
            font={13}
            fontWeight="bold"
            fontDesign="rounded"
            monospacedDigit={true}
            minScaleFactor={0.7}
            allowsTightening={true}
            lineLimit={1}
          >
            {!first
              ? "--"
              : hasReal
              ? `${Math.round(first.primaryWindow.remainingPercent)}`
              : first.balanceText || "有效"}
          </Text>
        }
      />
    </ZStack>
  )
}

function AccessoryRectangularWidget(props: { payload: WidgetSnapshotPayload; theme: ThemePalette }) {
  const { payload } = props
  const first = payload.quotas[0]
  const hasReal = Boolean(first?.hasRealWindows)
  const frac = !first ? 0 : hasReal ? Math.min(1, Math.max(0, first.primaryWindow.remainingPercent / 100)) : 1
  const countdown =
    first && hasReal ? formatCountdownShort(first.primaryWindow.resetSecs, first.primaryWindow.resetsAt) : ""

  return (
    <ZStack>
      <AccessoryWidgetBackground />
      <VStack alignment="leading" spacing={3} padding={{ horizontal: 6, vertical: 4 }} frame={{ maxWidth: "infinity" }}>
        <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
          <Text font={12} fontWeight="bold" lineLimit={1}>
            {first ? first.name : "Magpie"}
          </Text>
          <Spacer />
          <Text
            font={11.5}
            fontWeight="semibold"
            monospacedDigit={true}
            lineLimit={1}
            fixedSize={{ horizontal: true, vertical: false }}
          >
            {formatMoney(payload.todayCostUsd, payload.currency, payload.fxRate)}
          </Text>
        </HStack>
        {first && hasReal ? (
          <Gauge
            value={frac}
            min={0}
            max={1}
            gaugeStyle="accessoryLinearCapacity"
            label={<Text>{first.name}</Text>}
            labelsHidden={true}
          />
        ) : null}
        <Text font={10.5} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
          {first
            ? hasReal
              ? `余 ${Math.round(first.primaryWindow.remainingPercent)}%${countdown ? ` · ${countdown}` : ""}`
              : first.balanceText
              ? `余额 ${first.balanceText}`
              : first.until
              ? `有效至 ${first.until.slice(0, 10)}`
              : "套餐生效中"
            : `${formatCount(payload.todayCalls)} 次调用`}
        </Text>
      </VStack>
    </ZStack>
  )
}

export function WidgetRootView(props: { payload: WidgetSnapshotPayload }) {
  const { payload } = props
  const theme = getTheme(payload.palette)
  const transparent = isWidgetTransparentContext(payload)
  const family = Widget.family

  if (family === "accessoryCircular") {
    return <AccessoryCircularWidget payload={payload} theme={theme} />
  }
  if (family === "accessoryRectangular") {
    return <AccessoryRectangularWidget payload={payload} theme={theme} />
  }

  const content =
    family === "systemSmall" ? (
      <SmallWidget payload={payload} theme={theme} />
    ) : family === "systemMedium" ? (
      <MediumWidget payload={payload} theme={theme} />
    ) : (
      <LargeWidget payload={payload} theme={theme} />
    )

  // 使用 widgetBackground 自动适配透明小组件、模糊小组件、壁纸模拟透明与 iOS 强调染色模式
  const rootBackdrop = transparent
    ? undefined
    : payload.transparentStyle === "frosted"
    ? "ultraThinMaterial"
    : theme.canvas

  return (
    <ZStack
      frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
      widgetBackground={rootBackdrop}
    >
      {content}
    </ZStack>
  )
}
