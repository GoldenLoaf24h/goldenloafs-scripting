export type CurrencyCode = "CNY" | "USD"

export type UsagePeriod = "today" | "7d" | "30d"

export type WidgetTransparentStyle = "auto" | "clear" | "frosted"

export type RootTabIndex = 0 | 1 | 2 | 3

export type RoutingSegmentId = "trace" | "control"

export type QuotaSortMode = "abundant" | "urgent" | "pinned" | "name"

export interface MagpieSettings {
  baseUrl: string
  reduceMotion: boolean
  currency: CurrencyCode
  period: UsagePeriod
  privacyMask: boolean
  demoMode: boolean
  autoPollSeconds: number
  widgetTransparentStyle: WidgetTransparentStyle
  widgetRefreshMinutes: number
  pinnedQuotaKeys: string[]
  quotaSortMode: QuotaSortMode
}

export interface MagpieConnectionConfig {
  baseUrl: string
  webKey: string
  cookieName: string
}

// ---------- Raw Magpie API Shapes ----------

export interface MagpieTrafficResponse {
  up: number
  down: number
  requests: number
}

export interface MagpieStateOption {
  value: string
  label?: string
  note?: string
  group?: string
  ref?: string
  pick?: boolean
}

export interface MagpieAgentField {
  key: string
  label: string
  value: string
  options?: MagpieStateOption[] | null
  list?: number
}

export interface MagpieStateAgent {
  id: string
  name: string
  icon?: string
  path?: string
  wired?: boolean
  native?: boolean
  fields?: MagpieAgentField[]
  own?: MagpieAgentField[]
  models?: {
    shown?: number
    listed?: number
    names?: string[]
  }
}

export interface MagpieStateResponse {
  agents?: MagpieStateAgent[]
  fx?: {
    rate?: number
    at?: string
    stale?: boolean
  }
  served?: number
  gateway?: string
  settings?: Record<string, unknown> & {
    gatewayPaused?: boolean
    currency?: string
  }
  options?: MagpieStateOption[]
  optionLists?: number[][]
  notice?: string
  error?: string
  fix?: string
}

export interface MagpieUsageBucket {
  label: string
  time?: string
  calls: number
  errors?: number
  retried?: number
  canceled?: number
  input?: number
  output?: number
  cache_read?: number
  cache_write?: number
  reasoning?: number
  cost?: number
  credits?: number
  timed?: number
  ttft_ms?: number
  decode_ms?: number
  decode_out?: number
}

export interface MagpieUsageEntity {
  id: string
  name?: string
  sub?: string
  provider?: string
  model?: string
  calls: number
  errors?: number
  input?: number
  output?: number
  cache_read?: number
  reasoning?: number
  cost?: number
  timed?: number
  ttft_ms?: number
  decode_ms?: number
  decode_out?: number
}

export interface MagpieUsageResponse {
  period: string
  since?: string
  calls: number
  errors: number
  retried?: number
  canceled?: number
  input: number
  output: number
  cache_read: number
  cache_write?: number
  reasoning?: number
  cost: number
  credits?: number
  timed?: number
  ttft_ms?: number
  decode_ms?: number
  decode_out?: number
  decode_n?: number
  up_bytes?: number
  down_bytes?: number
  bucket?: string
  series?: MagpieUsageBucket[]
  agents?: MagpieUsageEntity[]
  providers?: MagpieUsageEntity[]
  models?: MagpieUsageEntity[]
  accounts?: MagpieUsageEntity[]
}

export interface MagpieHeatmapDay {
  date: string
  calls: number
  tokens: number
  cost: number
}

export interface MagpieHeatmapResponse {
  from: string
  to: string
  days: MagpieHeatmapDay[]
}

export interface MagpieQuotaWindow {
  name: string
  used: number
  resetsAt?: string
  resetSecs?: number
  display?: string
  limit?: number
  unit?: string
  aside?: boolean
  startsAt?: string
  period?: number
  trayKind?: string
  credits?: boolean
  forModels?: string[]
  holds?: {
    tokens?: number
    cost?: number
    used?: number
    since?: string
  }
}

export interface MagpieQuotaEntry {
  provider: string
  name: string
  icon?: string
  plan?: string
  user?: string
  windows?: MagpieQuotaWindow[]
  balance?: string
  estimate?: {
    set?: number
    spent?: number
    left?: number
  }
  until?: string
  readAt?: string
  lastServedAt?: string
  resets?: {
    count?: number
    until?: string
    each?: Array<{ until?: string; id?: string }>
  }
  checkins?: boolean
}

export interface MagpieQuotaHistoryPoint {
  at: string
  left: number
  resetsAt?: string
}

export interface MagpieQuotaHistoryEntry {
  provider: string
  user?: string
  lines?: Array<{
    name: string
    points?: MagpieQuotaHistoryPoint[]
  }>
}

export interface MagpieTraceTry {
  id?: string
  model?: string
  start?: string
  done?: boolean
  status?: number
  ms?: number
  served?: string
  error?: string
}

export interface MagpieTraceRoute {
  seq: number
  id: number
  time: string
  agent?: string
  session?: string
  kind?: string
  model?: string
  provider?: string
  served?: string
  effort?: string
  group?: {
    id?: string
    ref?: string
    name?: string
    routing?: string
  }
  order?: Array<{
    id?: string
    provider?: string
    name?: string
    model?: string
    used?: number
  }>
  tries?: MagpieTraceTry[]
  done?: boolean
  status?: number
  error?: string
  ms?: number
  tokens?: number
  out?: number
  cost?: number
}

export interface MagpieTraceResponse {
  seq: number
  now?: string
  totals?: {
    requests: number
    rerouted: number
    errors: number
  }
  routes?: MagpieTraceRoute[]
}

export interface MagpieGroupMemberInfo {
  id: string
  ready?: boolean
  provider?: string
  name?: string
  model?: string
}

export interface MagpieGroupEntry {
  id: string
  name: string
  members?: string[]
  routing?: string | null
  ready?: boolean
  effort?: string
  memberInfo?: MagpieGroupMemberInfo[]
  holds?: unknown[]
  rules?: unknown[]
}

export interface MagpieGroupsResponse {
  groups?: MagpieGroupEntry[]
}

export interface MagpieGroupsSavedResponse {
  period: string
  cost: number
  alone: number
  calls: number
  unpriced?: number
  groups?: Array<{
    id: string
    name: string
    cost: number
    alone: number
    member?: string
    calls: number
    daily?: Array<[number, number]>
  }>
  days?: Array<{
    day: string
    cost: number
    alone: number
  }>
}

export interface MagpieContextAgent {
  agent: string
  requests: number
  sessions: number
  errors: number
  calls: number
  median: number
  p90: number
  baseline: number
  window: number
  cache: number
  growth: number
  peakFill: number
  compacts: number
  shares?: Record<string, number>
  mcp?: number
  score: number
  tags?: Array<{
    key: string
    tone?: string
    value?: number
  }>
  models?: string[]
}

export interface MagpieContextResponse {
  days?: number
  agents?: MagpieContextAgent[]
}

export interface MagpieMcpTool {
  name: string
  calls: number
  failed: number
  p50?: number
  p95?: number
  last_error?: string
  last_error_at?: string
}

export interface MagpieMcpServer {
  name: string
  calls: number
  failed: number
  p50?: number
  p95?: number
  last?: string
  tools?: MagpieMcpTool[]
}

export interface MagpieMcpUsageResponse {
  period: string
  calls: number
  failed: number
  p50?: number
  p95?: number
  series?: number[]
  failed_series?: number[]
  servers?: MagpieMcpServer[]
  failures?: Array<{
    server: string
    tool: string
    error: string
    count: number
    t?: string
  }>
}

export interface MagpieRestInfo {
  key: string
  until?: string
  reason?: string
  why?: string
  model?: string
  probed?: boolean
}

export interface MagpieProviderEntry {
  id: string
  name: string
  icon?: string
  account?: {
    user?: string
    agent?: string
    agentName?: string
    agentIcon?: string
  }
  preset?: string
  billing?: string
  billingKind?: string
  ready?: boolean
  off?: boolean
  models?: Array<string | { id?: string; name?: string; on?: boolean }>
  accountRests?: Record<string, MagpieRestInfo[]>
  keyList?: Array<{
    name?: string
    masked?: string
    on?: boolean
    rest?: MagpieRestInfo | null
  }>
}

export interface MagpieGatewayRuntime {
  url?: string
  running?: boolean
  mine?: boolean
  paused?: boolean
  version?: string
  models?: number
}

export interface MagpieProvidersResponse {
  providers?: MagpieProviderEntry[]
  gateway?: MagpieGatewayRuntime
}

// ---------- Normalized UI Models ----------

export interface NormalizedQuotaWindow {
  name: string
  displayName: string
  remainingPercent: number
  usedPercent: number
  overLimit?: boolean
  resetSecs?: number
  resetsAt?: string
  displayValue?: string
  unit?: string
  isCredits?: boolean
  isSynthetic?: boolean
}

export interface NormalizedQuotaCard {
  key: string
  provider: string
  name: string
  icon?: string
  plan: string
  user: string
  hasRealWindows: boolean
  isBalanceOnly?: boolean
  isSubscriptionOnly?: boolean
  balanceText?: string
  estimate?: {
    set?: number
    spent?: number
    left?: number
  }
  until?: string
  windows: NormalizedQuotaWindow[]
  primaryWindow: NormalizedQuotaWindow
  worstRemainingPercent: number
  isExhausted: boolean
  resetCardsCount: number
  resetCardsUntil?: string
  readAt?: string
  lastServedAt?: string
  pinned: boolean
}

export interface NormalizedCooldownItem {
  key: string
  providerId: string
  providerName: string
  providerIcon?: string
  subject: string
  model?: string
  until?: string
  reason?: string
}

export interface NormalizedAgentControl {
  id: string
  name: string
  icon?: string
  wired: boolean
  native: boolean
  primaryFieldKey: string
  primaryFieldLabel: string
  currentModelValue: string
  currentModelLabel: string
  availableOptions: MagpieStateOption[]
  allFields: Array<{
    key: string
    label: string
    value: string
    options: MagpieStateOption[]
  }>
}

export interface MagpieTraceOrderItem {
  id?: string
  provider?: string
  name?: string
  model?: string
  used?: number
}

export interface NormalizedTraceItem {
  id: number
  seq: number
  time: string
  agent: string
  agentIcon?: string
  session?: string
  kind?: string
  requestedModel: string
  servedModel: string
  provider: string
  providerIcon?: string
  effort?: string
  groupId?: string
  groupName?: string
  groupRouting?: string
  done: boolean
  status: number
  error?: string
  rerouted: boolean
  isError: boolean
  ms: number
  tokens: number
  outTokens: number
  costUsd: number
  tries: MagpieTraceTry[]
  order: MagpieTraceOrderItem[]
  orderCount: number
}

export interface DashboardSnapshot {
  fetchedAt: string
  period: UsagePeriod
  isDemo: boolean
  fxRate: number
  gatewayPaused: boolean
  gatewayRunning: boolean
  gatewayMine: boolean
  servedModelsCount: number
  iconMap: Record<string, string>
  traffic: MagpieTrafficResponse
  usage: MagpieUsageResponse
  saved: MagpieGroupsSavedResponse
  heatmap: MagpieHeatmapDay[]
  quotas: NormalizedQuotaCard[]
  quotaHistory: MagpieQuotaHistoryEntry[]
  cooldowns: NormalizedCooldownItem[]
  agents: NormalizedAgentControl[]
  groups: MagpieGroupEntry[]
  providers: MagpieProviderEntry[]
  traces: NormalizedTraceItem[]
  traceSeq: number
  traceTotals: { requests: number; rerouted: number; errors: number }
  contextAgents: MagpieContextAgent[]
  mcp: MagpieMcpUsageResponse | null
  partialErrors: string[]
  detailsPending?: boolean
}

export interface WidgetSnapshotPayload {
  fetchedAt: string
  isDemo: boolean
  isRefreshing?: boolean
  currency: CurrencyCode
  fxRate: number
  transparentStyle: WidgetTransparentStyle
  privacyMask: boolean
  gatewayPaused: boolean
  activeRequests: number
  todayCalls: number
  todayErrors: number
  todayCostUsd: number
  todaySavedUsd: number
  todayCacheRatio: number
  todayTotalTokens?: number
  todayCacheReadTokens?: number
  todayInputTokens?: number
  todayOutputTokens?: number
  todayAvgTtftMs: number
  todaySeries: Array<{ label: string; calls: number; cost: number }>
  cooldownCount: number
  quotas: NormalizedQuotaCard[]
}
