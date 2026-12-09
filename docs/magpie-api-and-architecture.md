# Magpie Dashboard 架构与 API 契约（v5.0.0）

> 对应源码路径：`scripts/magpie-dashboard/`（29 个 TS/TSX 模块 + 63 个内置供应商图标）。

---

## 1. 信息架构与导航树

```text
DashboardRootView (TabView · 4 个原生主标签 + 共享 NavigationStack & zoomNamespace)
├── Tab 0: 总览 (OverviewTab)
│   ├── 一屏主仪表舱（网关状态 + 效能评分胶囊 + 实花/省钱 + 动画趋势图/评分环）
│   │   └── [Hero-Zoom] → AnalyticsDetailView（4 维算法效能分解 + 省钱战报 + 全模型排行）
│   ├── 2×2 Bento 矩阵
│   │   ├── 缓存与战报 → [Hero-Zoom] AnalyticsDetailView
│   │   ├── 实时路由   → [Hero-Zoom] LiveRoutingPortalView（独立双向缩放指挥舱）
│   │   ├── 网关管控   → Tab 2 (control)
│   │   └── 健康体检   → Tab 3 (health)
│   └── 账号额度雷达（交错生长柱状图）→ [Hero-Zoom] QuotaDetailSheet
├── Tab 1: 额度 (QuotasTab) → [Hero-Zoom] QuotaDetailSheet
├── Tab 2: 路由 (RoutingTab: 实时轨迹 / 网关管控)
│   ├── LiveRouteStage → [Hero-Zoom] TraceDetailView（完整链路诊断 + 尝试瀑布流）
│   ├── CandidateProviderPoolSection（按提供商合并 + 120Hz 手风琴 + 优选分）
│   ├── TraceStreamDetailView（全量轨迹筛选）
│   └── RoutingGroupDetailView（路由组顺位详情）
└── Tab 3: 体检 (HealthTab) → [Hero-Zoom] McpServerDetailView（含工具调用柱状图）
```

---

## 2. 核心模块职责

| 模块 | 职责 |
| --- | --- |
| `services/magpie_client.ts` | 封装 Magpie 远程 HTTP API 请求、鉴权与超时控制 |
| `services/normalizers.ts` | 原始 JSON 清洗、图标映射、增量轨迹合并（`mergeTraces`）与额度排序 |
| `services/snapshot.ts` | `DashboardReader`：O(1) 同步 `peek()` SWR 缓存、并发去重（`inflight`）、结构签名短路、分层 TTL |
| `utils/scoring.ts` | 4 维网关效能算法引擎（`computeGatewayIntelligence`）与供应商亲和度评分（`computeProviderAffinity`） |
| `utils/motion.ts` | 统一弹簧/脉冲曲线缓存、`drawerTransition`、触觉反馈与 `reduceMotion` 开关 |
| `components/Primitives.tsx` | `ProgressRing`、`QuotaProgressBar`、`AnimatedBarColumn`、`AnimatedChartReveal`、`StatTile`、`InlineBanner` |
| `components/LiveRouteStage.tsx` | 单时钟 3 相位光纤拓扑流（`LiveRouteTopologyFlow`）与 120Hz 合并优选池（`CandidateProviderPoolSection`） |
| `components/Surface.tsx` | 深浅色自适应 `HeroGlassCard`、`SurfaceCard`、`Hairline`、`insetListRowProps` |
| `widgets/WidgetViews.tsx` | 桌面小组件渲染视图与快照消费 |

---

## 3. 分层缓存 TTL 与轮询策略（`DashboardReader`）

| Scope | 核心接口与 TTL | 轮询 / 预取策略 |
| --- | --- | --- |
| `overview` | `state`(18s), `traffic`(8s), `usage`(20s), `savings`(60s), `providers`(60s), `quotas`(120s), `heatmap`(300s) | 首屏稳定后 420ms 后台静默预取 `trace` |
| `trace` | `trace`(1.2s 增量 `after=seq`), `state`(90s), `providers`(90s), `groups`(180s) | 流式进行中 `2.0s`；全部空闲自动降频至 `3.5s` |
| `quotas` | `quotas`(120s), `quotaHistory`(300s) | 支持单账号/批量并发（concurrency=3）强制刷新 |
| `control` | `state`(18s), `providers`(25s), `groups`(120s) | 写操作成功后自动 `invalidate()` 并触发小组件刷新 |
| `health` | `context`(120s), `mcp`(120s), `state`(60s) | 按需加载 |

---

## 4. 算法评分公式（`utils/scoring.ts`）

### 4.1 网关效能综合指数（0–100）
$$\text{Total} = 0.30 \times \text{Stability} + 0.30 \times \text{Efficiency} + 0.20 \times \text{Velocity} + 0.20 \times \text{Runway}$$
- **评级阈值**：`≥92: S` / `≥84: A+` / `≥74: A` / `≥60: B` / `<60: C`。
- **链路稳定**：按错误率（×260）、重试率（×65）与冷却通道数（每路 -7，上限 -28）扣分。
- **省费缓存**：融合智能路由省费比例与 Prompt 缓存命中率。
- **响应速率**：融合首字延迟对数衰减曲线（900ms 基准）与解码吞吐 `tok/s`（65 tok/s 满分）。
- **额度续航**：真实受限窗口平均余量减去告急账号惩罚（每告急账号 -8）。

### 4.2 供应商组亲和度（`优选 XX`，18–99）
综合组内最高顺位（`firstRank`）、实时执行状态（`running +8` / `success +10` / `failed -38`）、平均剩余额度奖励、实测延迟奖惩与多账号冗余深度（`itemCount`）。
