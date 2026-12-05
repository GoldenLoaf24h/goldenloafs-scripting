import type {
  DashboardSnapshot,
  MagpieContextAgent,
  MagpieGroupEntry,
  MagpieMcpUsageResponse,
  NormalizedAgentControl,
  NormalizedCooldownItem,
  NormalizedQuotaCard,
  NormalizedTraceItem,
} from "../models/types"

function isoMinus(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString()
}

function isoPlus(hours: number): string {
  return new Date(Date.now() + hours * 3_600_000).toISOString()
}

const DEMO_QUOTAS: NormalizedQuotaCard[] = [
  {
    key: "codex:team@example.com",
    provider: "codex",
    name: "ChatGPT",
    plan: "Team",
    user: "team@example.com",
    hasRealWindows: true,
    windows: [
      {
        name: "5 hours",
        displayName: "5 小时窗",
        remainingPercent: 82,
        usedPercent: 18,
        resetSecs: 10_222,
        resetsAt: isoPlus(2.84),
      },
      {
        name: "7 days",
        displayName: "7 天周窗",
        remainingPercent: 64,
        usedPercent: 36,
        resetSecs: 86_400,
        resetsAt: isoPlus(24),
      },
    ],
    primaryWindow: {
      name: "5 hours",
      displayName: "5 小时窗",
      remainingPercent: 82,
      usedPercent: 18,
      resetSecs: 10_222,
      resetsAt: isoPlus(2.84),
    },
    worstRemainingPercent: 64,
    isExhausted: false,
    resetCardsCount: 2,
    resetCardsUntil: isoPlus(5),
    readAt: isoMinus(2),
    pinned: true,
  },
  {
    key: "claude:pro@company.ai",
    provider: "claude",
    name: "Claude",
    plan: "Pro",
    user: "pro@company.ai",
    hasRealWindows: true,
    windows: [
      {
        name: "5 hours",
        displayName: "5 小时窗",
        remainingPercent: 12,
        usedPercent: 88,
        resetSecs: 3_600,
        resetsAt: isoPlus(1),
      },
    ],
    primaryWindow: {
      name: "5 hours",
      displayName: "5 小时窗",
      remainingPercent: 12,
      usedPercent: 88,
      resetSecs: 3_600,
      resetsAt: isoPlus(1),
    },
    worstRemainingPercent: 12,
    isExhausted: false,
    resetCardsCount: 0,
    readAt: isoMinus(6),
    pinned: false,
  },
  {
    key: "deepseek:api-wallet",
    provider: "deepseek",
    name: "DeepSeek",
    plan: "按量计费",
    user: "api-wallet",
    hasRealWindows: false,
    balanceText: "¥24.00",
    windows: [
      {
        name: "balance",
        displayName: "可用余额",
        remainingPercent: 48,
        usedPercent: 52,
        displayValue: "¥24.00",
        unit: "CNY",
        isCredits: true,
        isSynthetic: true,
      },
    ],
    primaryWindow: {
      name: "balance",
      displayName: "可用余额",
      remainingPercent: 48,
      usedPercent: 52,
      displayValue: "¥24.00",
      unit: "CNY",
      isCredits: true,
      isSynthetic: true,
    },
    worstRemainingPercent: 101,
    isExhausted: false,
    resetCardsCount: 0,
    readAt: isoMinus(4),
    pinned: false,
  },
  {
    key: "workbuddy:free@team",
    provider: "workbuddy",
    name: "WorkBuddy",
    plan: "Free",
    user: "free@team",
    hasRealWindows: true,
    windows: [
      {
        name: "credits",
        displayName: "月度积分",
        remainingPercent: 100,
        usedPercent: 0,
        resetSecs: 2_048_000,
        displayValue: "500 / 500",
        unit: "credits",
      },
    ],
    primaryWindow: {
      name: "credits",
      displayName: "月度积分",
      remainingPercent: 100,
      usedPercent: 0,
      resetSecs: 2_048_000,
      displayValue: "500 / 500",
      unit: "credits",
    },
    worstRemainingPercent: 100,
    isExhausted: false,
    resetCardsCount: 0,
    readAt: isoMinus(1),
    pinned: false,
  },
]

const DEMO_AGENTS: NormalizedAgentControl[] = [
  {
    id: "codex",
    name: "Codex",
    wired: true,
    native: true,
    primaryFieldKey: "model",
    primaryFieldLabel: "模型",
    currentModelValue: "group/auto",
    currentModelLabel: "Auto（临期优先）",
    availableOptions: [
      { value: "group/auto", label: "Auto（临期优先）" },
      { value: "codex/gpt-6.2-astra", label: "GPT-6.2 Astra" },
      { value: "deepseek/deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash" },
    ],
    allFields: [],
  },
  {
    id: "claude",
    name: "Claude Code",
    wired: true,
    native: true,
    primaryFieldKey: "model",
    primaryFieldLabel: "模型",
    currentModelValue: "group/claude-opus-5.5",
    currentModelLabel: "Claude Opus 5.5",
    availableOptions: [
      { value: "group/claude-opus-5.5", label: "Claude Opus 5.5" },
      { value: "codex/gpt-6.2-sol", label: "GPT-6.2 Sol" },
    ],
    allFields: [],
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    wired: false,
    native: true,
    primaryFieldKey: "model",
    primaryFieldLabel: "模型",
    currentModelValue: "gemini/gemini-4-neon",
    currentModelLabel: "Gemini 4 Neon",
    availableOptions: [
      { value: "gemini/gemini-4-neon", label: "Gemini 4 Neon" },
    ],
    allFields: [],
  },
]

function buildDemoTraces(): NormalizedTraceItem[] {
  const now = Date.now()
  return Array.from({ length: 24 }, (_, idx) => {
    const status = idx === 5 || idx === 17 ? 500 : idx === 11 ? 429 : 200
    const rerouted = status !== 200
    return {
      id: now - idx * 23_000,
      seq: 80_000 - idx,
      time: new Date(now - idx * 23_000).toISOString(),
      agent: idx % 3 === 0 ? "codex" : idx % 3 === 1 ? "claude" : "gemini",
      requestedModel: idx % 2 === 0 ? "group/auto" : "group/claude-opus-5.5",
      servedModel: idx % 2 === 0 ? "deepseek-v4.1-flash" : "claude-opus-5.5",
      provider: idx % 2 === 0 ? "workbuddy" : "claude",
      groupName: idx % 2 === 0 ? "Auto" : "Claude Opus 5.5",
      done: idx > 0,
      status,
      rerouted,
      isError: status >= 400,
      ms: 1400 + (idx * 370) % 5200,
      tokens: 4200 + (idx * 811) % 18_000,
      outTokens: 380 + (idx * 97) % 1600,
      costUsd: 0.003 + (idx % 7) * 0.0024,
      tries:
        rerouted
          ? [
              { model: "workbuddy/deepseek-v4.1-flash", status, ms: 980, done: true, served: "workbuddy" },
              { model: "raccoon/sn-deepseek-v4-1-flash-1017", status: 200, ms: 820, done: true, served: "raccoon" },
            ]
          : [{ model: "codex/gpt-6.2-astra", status: 200, ms: 1600, done: true, served: "codex" }],
      orderCount: 6,
    }
  })
}

const DEMO_GROUPS: MagpieGroupEntry[] = [
  {
    id: "auto",
    name: "Auto",
    routing: "expiring",
    ready: true,
    members: ["codex/gpt-6.2-astra", "claude/claude-opus-5.5", "workbuddy/deepseek-v4.1-flash"],
    memberInfo: [
      { id: "codex/gpt-6.2-astra", ready: true, provider: "codex", name: "GPT-6.2 Astra", model: "gpt-6.2-astra" },
      { id: "claude/claude-opus-5.5", ready: true, provider: "claude", name: "Claude Opus 5.5", model: "claude-opus-5.5" },
      { id: "workbuddy/deepseek-v4.1-flash", ready: false, provider: "workbuddy", name: "DeepSeek V4.1 Flash", model: "deepseek-v4.1-flash" },
    ],
  },
  {
    id: "deepseek-v4.1-flash",
    name: "DeepSeek V4.1 Flash",
    routing: "fast",
    ready: true,
    members: ["codearts/deepseek-v4.1-flash-1017", "raccoon/sn-deepseek-v4-1-flash-1017"],
    memberInfo: [
      { id: "codearts/deepseek-v4.1-flash-1017", ready: true, provider: "codearts", name: "DeepSeek V4.1 Flash", model: "deepseek-v4.1-flash-1017" },
      { id: "raccoon/sn-deepseek-v4-1-flash-1017", ready: true, provider: "raccoon", name: "DeepSeek V4.1 Flash", model: "sn-deepseek-v4-1-flash-1017" },
    ],
  },
  {
    id: "claude-opus-5.5",
    name: "Claude Opus 5.5",
    routing: "order",
    ready: true,
    members: ["claude/claude-opus-5.5", "codex/gpt-6.2-sol"],
    memberInfo: [
      { id: "claude/claude-opus-5.5", ready: true, provider: "claude", name: "Claude Opus 5.5", model: "claude-opus-5.5" },
      { id: "codex/gpt-6.2-sol", ready: true, provider: "codex", name: "GPT-6.2 Sol", model: "gpt-6.2-sol" },
    ],
  },
]

const DEMO_CONTEXT_AGENTS: MagpieContextAgent[] = [
  {
    agent: "codex",
    requests: 4844,
    sessions: 15,
    errors: 41,
    calls: 9200,
    median: 172_557,
    p90: 261_229,
    baseline: 34_862,
    window: 1_048_576,
    cache: 0.94,
    growth: 1322,
    peakFill: 0.73,
    compacts: 69,
    shares: { chat: 0.27, files: 0.08, results: 0.44, skills: 0.04, system: 0.1, tools: 0.07 },
    mcp: 2175,
    score: 100,
    tags: [
      { key: "cache", tone: "sage", value: 1 },
      { key: "lean", tone: "sage", value: 1 },
      { key: "pace", tone: "accent", value: 0.82 },
    ],
    models: ["gpt-6.2-astra", "deepseek-v4.1-flash"],
  },
  {
    agent: "claude",
    requests: 1284,
    sessions: 18,
    errors: 1,
    calls: 1306,
    median: 139_294,
    p90: 211_966,
    baseline: 47_906,
    window: 1_048_576,
    cache: 0.81,
    growth: 1294,
    peakFill: 0.23,
    compacts: 9,
    shares: { chat: 0.14, files: 0.46, results: 0.08, skills: 0.03, system: 0.1, tools: 0.11, memory: 0.08 },
    mcp: 2167,
    score: 97,
    tags: [
      { key: "cache", tone: "accent", value: 0.88 },
      { key: "lean", tone: "sage", value: 1 },
    ],
    models: ["claude-opus-5.5"],
  },
  {
    agent: "gemini",
    requests: 702,
    sessions: 9,
    errors: 4,
    calls: 760,
    median: 96_400,
    p90: 188_200,
    baseline: 28_000,
    window: 1_048_576,
    cache: 0.62,
    growth: 1040,
    peakFill: 0.55,
    compacts: 18,
    shares: { chat: 0.33, files: 0.12, results: 0.21, skills: 0.05, system: 0.2, tools: 0.09 },
    mcp: 640,
    score: 78,
    tags: [{ key: "pace", tone: "amber", value: 0.58 }],
    models: ["gemini-4-neon"],
  },
]

const DEMO_MCP: MagpieMcpUsageResponse = {
  period: "7d",
  calls: 5200,
  failed: 18,
  p50: 420,
  p95: 1840,
  series: [620, 700, 660, 820, 900, 760, 740],
  failed_series: [1, 2, 0, 4, 3, 5, 3],
  servers: [
    {
      name: "context7",
      calls: 2100,
      failed: 4,
      p50: 380,
      p95: 1200,
      tools: [
        { name: "resolve-library-id", calls: 1200, failed: 2 },
        { name: "get-library-docs", calls: 900, failed: 2 },
      ],
    },
    {
      name: "browserpaw",
      calls: 1800,
      failed: 9,
      p50: 560,
      p95: 2600,
      tools: [
        { name: "navigate", calls: 900, failed: 3 },
        { name: "snapshot", calls: 600, failed: 4 },
      ],
    },
    {
      name: "filesystem",
      calls: 1300,
      failed: 5,
      p50: 120,
      p95: 480,
      tools: [
        { name: "read_file", calls: 700, failed: 1 },
        { name: "write_file", calls: 600, failed: 4 },
      ],
    },
  ],
  failures: [
    { server: "browserpaw", tool: "snapshot", error: "navigation timeout", count: 4, t: isoMinus(24) },
    { server: "filesystem", tool: "write_file", error: "permission denied", count: 2, t: isoMinus(60) },
  ],
}

const DEMO_COOLDOWNS: NormalizedCooldownItem[] = [
  {
    key: "claude-pro@company.ai",
    providerId: "claude",
    providerName: "Claude",
    subject: "pro@company.ai",
    model: "claude-opus-5.5",
    until: isoPlus(1.2),
    reason: "限流冷却",
  },
]

function buildDemoSeries(recentDays: number): Array<{ label: string; calls: number; cost: number }> {
  return Array.from({ length: recentDays }, (_, i) => {
    const hour = String(i).padStart(2, "0")
    return {
      label: recentDays > 1 ? `11-${String(26 + i).padStart(2, "0")}` : `${hour}:00`,
      calls: Math.round(1200 + 460 * Math.sin(i * 0.45) + (i % 5) * 80),
      cost: 3.2 + 1.35 * Math.cos(i * 0.35) + (i % 4) * 0.3,
    }
  })
}

function buildDemoHeatmap(): Array<{ date: string; calls: number; tokens: number; cost: number }> {
  return Array.from({ length: 78 }, (_, i) => {
    const d = new Date(Date.now() - (77 - i) * 86_400_000)
    const intensity = (i * 37) % 100
    return {
      date: d.toISOString().slice(0, 10),
      calls: intensity > 75 ? Math.round(300 + intensity * 2.2) : intensity > 35 ? Math.round(80 + intensity * 1.3) : (i * 7) % 40,
      tokens: Math.round(intensity * 24_000),
      cost: Number((intensity * 0.08).toFixed(2)),
    }
  })
}

export function buildDemoSnapshot(period: "today" | "7d" | "30d" = "today"): DashboardSnapshot {
  const series = buildDemoSeries(period === "today" ? 24 : period === "7d" ? 7 : 30)
  const totalCalls = series.reduce((acc, cur) => acc + cur.calls, 0)
  const totalCost = series.reduce((acc, cur) => acc + cur.cost, 0)
  return {
    fetchedAt: new Date().toISOString(),
    period,
    isDemo: true,
    fxRate: 6.68063,
    gatewayPaused: false,
    servedModelsCount: 20,
    traffic: { up: 6_149_739_364, down: 19_440_776, requests: 3 },
    usage: {
      period,
      since: isoMinus(60 * 12),
      calls: totalCalls,
      errors: 13,
      retried: 8,
      canceled: 4,
      input: 13_063_224,
      output: 1_049_948,
      cache_read: 123_445_780,
      cache_write: 0,
      reasoning: 595_422,
      cost: Number(totalCost.toFixed(2)),
      credits: 15.2,
      timed: 898,
      ttft_ms: 7_927_298,
      decode_ms: 7_946_796,
      decode_out: 895_181,
      up_bytes: 10_710_584_474,
      down_bytes: 152_165_758,
      series: series.map((p) => ({
        label: p.label,
        calls: p.calls,
        cost: p.cost,
        input: Math.round(p.calls * 8200),
        output: Math.round(p.calls * 640),
        cache_read: Math.round(p.calls * 92_000),
        reasoning: Math.round(p.calls * 340),
        errors: Math.round(p.calls * 0.008),
        ttft_ms: Math.round(p.calls * 8100),
        timed: p.calls,
      })),
    },
    saved: {
      period,
      cost: 21.32,
      alone: 54.33,
      calls: 4734,
      unpriced: 1867,
      groups: [
        { id: "auto", name: "Auto", cost: 4.98, alone: 28.48, calls: 160, member: "codex/gpt-6.2-astra" },
        { id: "deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash", cost: 16.33, alone: 25.84, calls: 4574, member: "raccoon/sn-deepseek-v4-1-flash-1017" },
      ],
      days: series.map((p, i) => ({
        day: p.label,
        cost: Number((p.cost * 0.4).toFixed(2)),
        alone: Number((p.cost * 1.1).toFixed(2)),
      })),
    },
    heatmap: buildDemoHeatmap(),
    quotas: DEMO_QUOTAS,
    quotaHistory: DEMO_QUOTAS.map((q, qIdx) => ({
      provider: q.provider,
      user: q.user,
      lines: q.windows.slice(0, 2).map((w, wIdx) => ({
        name: w.name,
        points: Array.from({ length: 14 }, (_, dayIdx) => {
          const date = new Date(Date.now() - (13 - dayIdx) * 86_400_000)
          const base = Math.max(12, Math.min(98, w.remainingPercent + Math.round(Math.sin(dayIdx * 0.7 + qIdx + wIdx) * 18)))
          return {
            at: date.toISOString(),
            left: dayIdx === 13 ? w.remainingPercent : base,
          }
        }),
      })),
    })),
    cooldowns: DEMO_COOLDOWNS,
    agents: DEMO_AGENTS,
    groups: DEMO_GROUPS,
    providers: [],
    traces: buildDemoTraces(),
    traceSeq: 80_000,
    traceTotals: { requests: 322, rerouted: 12, errors: 3 },
    contextAgents: DEMO_CONTEXT_AGENTS,
    mcp: DEMO_MCP,
    partialErrors: [],
  }
}
