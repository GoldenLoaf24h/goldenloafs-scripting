import { fetch } from "scripting"
import { isLocalHost, parseMagpieConnectionInput } from "../utils/format"
import type {
  MagpieConnectionConfig,
  MagpieContextResponse,
  MagpieGroupsResponse,
  MagpieGroupsSavedResponse,
  MagpieHeatmapResponse,
  MagpieMcpUsageResponse,
  MagpieProviderEntry,
  MagpieProvidersResponse,
  MagpieQuotaEntry,
  MagpieQuotaHistoryEntry,
  MagpieStateResponse,
  MagpieTraceResponse,
  MagpieTrafficResponse,
  MagpieUsageResponse,
  UsagePeriod,
} from "../models/types"

const IOS_USER_AGENT =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1"

export class MagpieApiError extends Error {
  readonly status?: number
  readonly code?: string
  readonly isAuthError: boolean
  readonly isNetworkError: boolean

  constructor(
    message: string,
    options: { status?: number; code?: string; isAuthError?: boolean; isNetworkError?: boolean } = {}
  ) {
    super(message)
    this.name = "MagpieApiError"
    this.status = options.status
    this.code = options.code
    this.isAuthError = Boolean(options.isAuthError)
    this.isNetworkError = Boolean(options.isNetworkError)
  }
}

export class MagpieRemoteClient {
  private readonly baseUrl: string
  private readonly cookieName: string
  private readonly webKey: string

  constructor(config: MagpieConnectionConfig, private readonly signal?: AbortSignal, private readonly readTimeout = 12_000) {
    const parsed = parseMagpieConnectionInput(config.baseUrl, config.webKey)
    if (!parsed.baseUrl || !parsed.webKey) throw new MagpieApiError("无效的 Magpie 控制台地址或密钥。")
    this.baseUrl = parsed.baseUrl
    this.cookieName = parsed.cookieName
    this.webKey = parsed.webKey
  }

  private headers(json: boolean): Record<string, string> {
    const h: Record<string, string> = {
      Accept: "application/json, text/plain, */*",
      "User-Agent": IOS_USER_AGENT,
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.7",
      Cookie: `${this.cookieName}=${this.webKey}`,
    }
    if (json) h["Content-Type"] = "application/json"
    return h
  }

  private explainFailure(status: number): MagpieApiError {
    if (status === 401) {
      return new MagpieApiError("访问密钥已失效或尚未授权，请在设置中重新粘贴控制台链接。", {
        status,
        code: "unauthorized",
        isAuthError: true,
      })
    }
    if (status === 403) {
      return new MagpieApiError("远程网关拒绝了本次请求：请确认控制台链接与密钥有效，且 Tailscale 或反向代理策略未拦截当前访问。", {
        status,
        code: "forbidden",
        isAuthError: true,
      })
    }
    if (status === 404) {
      return new MagpieApiError("该 Magpie 版本不提供此接口，或远程地址指向了错误的端口。", {
        status,
        code: "not_found",
      })
    }
    if (status >= 500) {
      return new MagpieApiError("Magpie 内部暂时不可用，请稍后重试。", {
        status,
        code: "server_error",
      })
    }
    return new MagpieApiError(
      `远程 Magpie 返回错误（HTTP ${status}）`,
      { status, code: "http_error" }
    )
  }

  private async requestJson<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    timeoutMs = this.readTimeout
  ): Promise<T> {
    const url = `${this.baseUrl}${path.startsWith("/") ? path : `/${path}`}`
    let res: Response
    try {
      res = await fetch(url, {
        method,
        headers: this.headers(method === "POST"),
        body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
        timeout: Math.max(1, Math.ceil(timeoutMs / 1000)),
        allowInsecureRequest: isLikelyLocalUrl(this.baseUrl),
        signal: this.signal,
        handleRedirect: () => null,
      })
    } catch {
      throw new MagpieApiError(
        "无法连接远程 Magpie，请检查网络、Tailscale 连通状态与控制台地址。",
        { code: "network_error", isNetworkError: true }
      )
    }

    if (!res.ok) throw this.explainFailure(res.status)
    if (res.status === 204 && method === "POST") return null as T
    let payload: unknown
    try {
      payload = await res.json()
    } catch {
      throw new MagpieApiError("Magpie 返回了无法解析的数据，可能被代理或登录页拦截。", {
        status: res.status,
        code: "invalid_json",
      })
    }
    if (payload == null || typeof payload !== "object") {
      throw new MagpieApiError("Magpie 返回了空数据或不受支持的数据格式。", { status: res.status })
    }
    const result = payload as { error?: unknown; ok?: boolean; success?: boolean }
    if (result.error || result.ok === false || result.success === false) {
      throw new MagpieApiError("Magpie 拒绝了请求，请在远程控制台检查详情。", { status: res.status })
    }
    return payload as T
  }

  // ---------------- Read-only telemetry ----------------

  getState(): Promise<MagpieStateResponse> {
    return this.requestJson<MagpieStateResponse>("GET", "/api/state")
  }

  getTraffic(): Promise<MagpieTrafficResponse> {
    return this.requestJson<MagpieTrafficResponse>("GET", "/api/usage/traffic")
  }

  getUsage(period: UsagePeriod): Promise<MagpieUsageResponse> {
    return this.requestJson<MagpieUsageResponse>("GET", `/api/usage?period=${encodeURIComponent(period)}`)
  }

  getGroupsSaved(period: UsagePeriod): Promise<MagpieGroupsSavedResponse> {
    return this.requestJson<MagpieGroupsSavedResponse>(
      "GET",
      `/api/groups/saved?period=${encodeURIComponent(period)}`
    )
  }

  getHeatmap(days = 78): Promise<MagpieHeatmapResponse> {
    return this.requestJson<MagpieHeatmapResponse>("GET", `/api/usage/heatmap?days=${days}`)
  }

  getQuotas(): Promise<MagpieQuotaEntry[]> {
    return this.requestJson<MagpieQuotaEntry[]>("GET", "/api/usage/quotas")
  }

  getQuotaHistory(days = 45): Promise<MagpieQuotaHistoryEntry[]> {
    return this.requestJson<MagpieQuotaHistoryEntry[]>(
      "GET",
      `/api/usage/quotas/history?days=${days}`
    )
  }

  getTrace(afterSeq = 0): Promise<MagpieTraceResponse> {
    return this.requestJson<MagpieTraceResponse>(
      "GET",
      `/api/gateway/trace?after=${Math.max(0, Math.floor(afterSeq))}`
    )
  }

  getContext(days = 7): Promise<MagpieContextResponse> {
    return this.requestJson<MagpieContextResponse>("GET", `/api/context?days=${days}`)
  }

  getMcpUsage(period: UsagePeriod): Promise<MagpieMcpUsageResponse> {
    return this.requestJson<MagpieMcpUsageResponse>(
      "GET",
      `/api/usage/mcp?period=${encodeURIComponent(period)}`
    )
  }

  getGroups(): Promise<MagpieGroupsResponse> {
    return this.requestJson<MagpieGroupsResponse>("GET", "/api/groups")
  }

  getProviders(): Promise<MagpieProvidersResponse> {
    return this.requestJson<MagpieProvidersResponse>("GET", "/api/providers")
  }

  getGroupSavings(): Promise<Record<string, unknown>> {
    return this.requestJson<Record<string, unknown>>("GET", "/api/groups/savings")
  }

  // ---------------- Remote controls ----------------

  async setGatewayPaused(on: boolean): Promise<MagpieStateResponse> {
    return this.requestJson<MagpieStateResponse>("POST", "/api/gateway/pause", { on }, 15_000)
  }

  async unrestCooldown(key: string): Promise<unknown> {
    return this.requestJson<unknown>("POST", "/api/gateway/unrest", { key }, 15_000)
  }

  async refreshQuota(provider: string, user?: string): Promise<MagpieQuotaEntry[]> {
    const query = `provider=${encodeURIComponent(provider)}${
      user ? `&user=${encodeURIComponent(user)}` : ""
    }`
    return this.requestJson<MagpieQuotaEntry[]>(
      "POST",
      `/api/usage/quotas/refresh?${query}`,
      {},
      30_000
    )
  }

  async setAgentField(agentId: string, field: string, value: string): Promise<MagpieStateResponse> {
    return this.requestJson<MagpieStateResponse>(
      "POST",
      "/api/set",
      { agent: agentId, field, value },
      30_000
    )
  }

  async stageAgentField(agentId: string, field: string, value: string): Promise<MagpieStateResponse> {
    return this.requestJson<MagpieStateResponse>(
      "POST",
      `/api/agents/stage/${encodeURIComponent(agentId)}`,
      { field, value },
      20_000
    )
  }

  async connectAgent(agentId: string): Promise<MagpieStateResponse> {
    return this.requestJson<MagpieStateResponse>(
      "POST",
      `/api/agents/connect/${encodeURIComponent(agentId)}`,
      {},
      30_000
    )
  }

  async testProvider(
    providerId: string,
    model?: string,
    account?: string
  ): Promise<unknown> {
    const body: Record<string, unknown> = { id: providerId, run: Date.now() }
    if (model) body.test = [model]
    if (account) body.account = account
    return this.requestJson<unknown>("POST", "/api/provider/test", body, 45_000)
  }

  async stopProviderTest(run: number): Promise<void> {
    try {
      await this.requestJson<unknown>("POST", "/api/provider/teststop", { run }, 6_000)
    } catch {}
  }

  async rescanAgents(): Promise<MagpieStateResponse> {
    return this.requestJson<MagpieStateResponse>("POST", "/api/agents/rescan", {}, 30_000)
  }

  async ping(): Promise<{ ok: boolean; latencyMs: number; message?: string }> {
    const started = Date.now()
    try {
      const traffic = await this.requestJson<MagpieTrafficResponse>("GET", "/api/usage/traffic", undefined, 8_000)
      if (!Number.isFinite(traffic.requests)) throw new MagpieApiError("返回内容不是 Magpie 控制台数据。")
      return { ok: true, latencyMs: Math.max(1, Date.now() - started) }
    } catch (err) {
      return {
        ok: false,
        latencyMs: Math.max(1, Date.now() - started),
        message: err instanceof Error ? err.message : "连接测试失败",
      }
    }
  }

  async fetchIconData(iconPath: string): Promise<Data | null> {
    if (!/^\/(?:api\/)?icons\/[a-z0-9_.-]{1,90}$/i.test(iconPath)) return null
    try {
      const res = await fetch(`${this.baseUrl}${iconPath}`, {
        method: "GET",
        headers: {
          Accept: "image/png,image/webp,image/jpeg,image/x-icon,*/*",
          "User-Agent": IOS_USER_AGENT,
          Cookie: `${this.cookieName}=${this.webKey}`,
        },
        timeout: 6,
        allowInsecureRequest: isLikelyLocalUrl(this.baseUrl),
        signal: this.signal,
        handleRedirect: () => null,
      })
      if (!res.ok) return null
      const bytes = await res.bytes()
      if (!bytes.length || bytes.length > 512_000) return null
      return Data.fromUint8Array(bytes)
    } catch {
      return null
    }
  }
}

export function isLikelyLocalUrl(baseUrl: string): boolean {
  try {
    return isLocalHost(new URL(baseUrl).hostname)
  } catch {
    return false
  }
}

export function providerFilterSuggestion(provider: MagpieProviderEntry): string {
  return provider.id || provider.name || ""
}

export function providerFirstModel(provider: MagpieProviderEntry): string | undefined {
  const models = provider.models
  if (!Array.isArray(models) || models.length === 0) return undefined
  for (const m of models) {
    if (typeof m === "string" && m.trim()) return m.trim()
    if (m && typeof m === "object" && m.on !== false && typeof m.id === "string" && m.id.trim()) {
      return m.id.trim()
    }
  }
  const first = models[0]
  return typeof first === "string" ? first : first?.id
}
