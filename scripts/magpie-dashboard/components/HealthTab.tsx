import {
  Button,
  Circle,
  HStack,
  Image,
  Section,
  Spacer,
  Text,
  VStack,
  useMemo,
  type CommonViewProps,
} from "scripting"
import type { DashboardSnapshot, MagpieMcpServer } from "../models/types"
import {
  contextHealthSummary,
  formatCount,
  formatLatency,
  formatTokensCompact,
  friendlyContextShareName,
  relativeTimeText,
} from "../utils/format"
import { hapticLight } from "../utils/motion"
import { contextShareColor, SystemTint, Type } from "../utils/theme"
import { ProgressRing, QuietEmptyState, QuotaProgressBar, StatTile, StatusPill } from "./Primitives"
import { insetListRowProps, SurfaceCard } from "./Surface"

export function HealthTab(props: {
  snapshot: DashboardSnapshot
  zoomNamespace?: NonNullable<CommonViewProps["matchedTransitionSource"]>["namespace"]
  onOpenMcpDetail: (server: MagpieMcpServer, source: string) => void
}) {
  const { snapshot, zoomNamespace } = props
  const mcpSuccessRate = useMemo(() => {
    if (!snapshot.mcp || snapshot.mcp.calls <= 0) return 1
    return Math.max(0, Math.min(1, (snapshot.mcp.calls - snapshot.mcp.failed) / snapshot.mcp.calls))
  }, [snapshot.mcp])

  return (
    <>
      {/* 上下文轻盈度体检 */}
      <Section header={<Text>上下文轻盈度体检</Text>}>
        {snapshot.contextAgents.length === 0 ? (
          <QuietEmptyState
            systemImage="heart.text.square"
            title="暂无上下文体检报告"
            message="完成若干轮对话后，Magpie 会自动分析各 Agent 的缓存命中与上下文膨胀情况。"
          />
        ) : (
          snapshot.contextAgents.slice(0, 6).map((ca, idx) => {
            const score = Number.isFinite(ca.score) ? Math.min(100, Math.max(0, Math.round(ca.score))) : 0
            const verdict = contextHealthSummary(score)
            const scoreColor =
              verdict.tone === "sage"
                ? SystemTint.good
                : verdict.tone === "amber"
                  ? SystemTint.warn
                  : verdict.tone === "coral"
                    ? SystemTint.danger
                    : SystemTint.accent

            const shares = Object.entries(ca.shares || {})
              .filter(([, val]) => typeof val === "number" && val > 0.03)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 4)

            return (
              <VStack key={`${ca.agent}-${idx}`} {...insetListRowProps()}>
                <SurfaceCard spacing={11} padding={14}>
                  <HStack alignment="center" spacing={12} frame={{ maxWidth: "infinity" }}>
                    <ProgressRing fraction={score / 100} size={48} lineWidth={5} color={scoreColor}>
                      <Text font={14} fontWeight="bold" fontDesign="rounded" monospacedDigit={true}>
                        {`${score}`}
                      </Text>
                    </ProgressRing>

                    <VStack alignment="leading" spacing={3} frame={{ maxWidth: "infinity", alignment: "leading" }}>
                      <HStack spacing={6} alignment="center">
                        <Text font={Type.title} fontWeight="semibold" lineLimit={1}>
                          {ca.agent}
                        </Text>
                        <StatusPill label={verdict.label} color={scoreColor} />
                      </HStack>
                      <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1} minScaleFactor={0.82}>
                        {`中位 ${formatTokensCompact(ca.median || 0)} · 缓存 ${Math.round((ca.cache || 0) * 100)}% · 压缩 ${ca.compacts || 0} 次`}
                      </Text>
                    </VStack>
                  </HStack>

                  {shares.length > 0 ? (
                    <VStack spacing={6} frame={{ maxWidth: "infinity" }}>
                      {shares.map(([k, v]) => (
                        <HStack key={k} spacing={8} alignment="center" frame={{ maxWidth: "infinity" }}>
                          <Circle fill={contextShareColor(k)} frame={{ width: 6, height: 6 }} />
                          <Text font={Type.caption} foregroundStyle="secondaryLabel" frame={{ width: 58, alignment: "leading" }} lineLimit={1}>
                            {friendlyContextShareName(k)}
                          </Text>
                          <QuotaProgressBar fraction={v} tint={contextShareColor(k)} />
                          <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true} frame={{ width: 34, alignment: "trailing" }}>
                            {`${Math.round(v * 100)}%`}
                          </Text>
                        </HStack>
                      ))}
                    </VStack>
                  ) : null}
                </SurfaceCard>
              </VStack>
            )
          })
        )}
      </Section>

      {/* MCP 工具调用健康（点击服务缩放进入二级工具明细页） */}
      <Section
        header={
          <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
            <Text>MCP 工具监控 · 轻点查看工具明细</Text>
            <Spacer />
            {snapshot.mcp && snapshot.mcp.calls > 0 ? (
              <StatusPill
                label={`成功率 ${Math.round(mcpSuccessRate * 100)}%`}
                color={mcpSuccessRate >= 0.95 ? SystemTint.good : SystemTint.warn}
              />
            ) : null}
          </HStack>
        }
      >
        {!snapshot.mcp || snapshot.mcp.calls === 0 ? (
          <QuietEmptyState
            systemImage="wrench.and.screwdriver"
            title="暂无 MCP 工具调用记录"
            message="当 Agent 通过 Magpie 调用 MCP 工具时，这里会展示响应延迟与故障明细。"
          />
        ) : (
          <>
            <HStack spacing={8} {...insetListRowProps()}>
              <StatTile
                label="工具调用"
                value={formatCount(snapshot.mcp.calls)}
                detail={`失败 ${snapshot.mcp.failed}`}
                color={SystemTint.accent}
              />
              <StatTile
                label="P50 响应"
                value={formatLatency(snapshot.mcp.p50 || 0)}
                detail={`P95 ${formatLatency(snapshot.mcp.p95 || 0)}`}
                color={SystemTint.good}
              />
            </HStack>

            {(snapshot.mcp.servers || []).slice(0, 8).map((srv) => {
              const okRate = srv.calls > 0 ? Math.max(0, (srv.calls - srv.failed) / srv.calls) : 1
              const barColor = okRate >= 0.95 ? SystemTint.good : okRate >= 0.8 ? SystemTint.warn : SystemTint.danger
              const source = `mcp-server:${srv.name}`
              return (
                <Button
                  key={srv.name}
                  buttonStyle="plain"
                  matchedTransitionSource={zoomNamespace ? { namespace: zoomNamespace, id: source } : undefined}
                  action={() => {
                    hapticLight()
                    props.onOpenMcpDetail(srv, source)
                  }}
                >
                  <VStack alignment="leading" spacing={6} padding={{ vertical: 2 }}>
                    <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                      <Text font={Type.subhead} fontWeight="semibold" foregroundStyle="label" lineLimit={1}>
                        {srv.name}
                      </Text>
                      <Spacer />
                      <Text font={Type.caption} foregroundStyle="secondaryLabel" monospacedDigit={true} lineLimit={1}>
                        {`${formatCount(srv.calls)} 次 · ${formatLatency(srv.p50 || 0)}`}
                      </Text>
                      <Image systemName="chevron.right" font={11} foregroundStyle="secondaryLabel" />
                    </HStack>
                    <QuotaProgressBar fraction={okRate} tint={barColor} />
                  </VStack>
                </Button>
              )
            })}
          </>
        )}
      </Section>

      {/* MCP 最近报错 */}
      {snapshot.mcp?.failures && snapshot.mcp.failures.length > 0 ? (
        <Section header={<Text>最近工具异常</Text>}>
          {snapshot.mcp.failures.slice(0, 6).map((fail, idx) => (
            <VStack key={`${fail.server}:${fail.tool}:${idx}`} alignment="leading" spacing={3} padding={{ vertical: 2 }}>
              <HStack alignment="center" frame={{ maxWidth: "infinity" }}>
                <Text font={Type.subhead} fontWeight="semibold" foregroundStyle={SystemTint.danger} lineLimit={1}>
                  {`${fail.server} · ${fail.tool}`}
                </Text>
                <Spacer />
                <Text font={Type.micro} foregroundStyle="secondaryLabel" monospacedDigit={true}>
                  {`${fail.count} 次${fail.t ? ` · ${relativeTimeText(fail.t)}` : ""}`}
                </Text>
              </HStack>
              <Text font={Type.caption} foregroundStyle="secondaryLabel" lineLimit={2}>
                {fail.error}
              </Text>
            </VStack>
          ))}
        </Section>
      ) : null}
    </>
  )
}
