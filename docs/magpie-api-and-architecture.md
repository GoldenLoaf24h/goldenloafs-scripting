# Magpie Dashboard 架构与 API 契约（v6.1.0）

> 对应源码路径：`scripts/magpie-dashboard/`（29 个有效 TS/TSX 模块 + 63 个内置供应商图标）。

---

## 1. 信息架构与多级层级导航栈（`routeStack`）

```text
DashboardRootView (TabView · 4 个原生主标签 + 共享 3 层 routeStack & zoomNamespace)
├── Tab 0: 总览 (OverviewTab)
│   ├── 一屏主仪表舱（网关状态 + 实时带宽胶囊 + 效能评分胶囊 + 实花/省钱 + 动画趋势图/评分环）
│   │   └── [Level 1 Hero-Zoom] → AnalyticsDetailView（4 维效能 + Token 光谱 + 日省钱柱图 + 28 天热力图 + 全模型排行）
│   ├── 2×2 Bento 矩阵（全部双向 Hero-Zoom 门户 + 交错预热 0ms SWR 直出）
│   │   ├── 缓存与战报 → [Level 1] AnalyticsDetailView
│   │   ├── 实时路由   → [Level 1] LiveRoutingPortalView
│   │   │   ├── 完整链路 → [Level 2 Hero-Zoom] TraceDetailView
│   │   │   └── 全部筛选 → [Level 2 Hero-Zoom] TraceStreamDetailView → [Level 3 Hero-Zoom] TraceDetailView
│   │   ├── 网关管控   → [Level 1] ControlPortalView（复用 GatewayControlSections）
│   │   │   ├── 路由组   → [Level 2 Hero-Zoom] RoutingGroupDetailView
│   │   │   └── 账号行   → [Level 2 Hero-Zoom] ProviderDetailView
│   │   └── 健康体检   → [Level 1] HealthPortalView（复用 HealthTab）
│   │       └── MCP 服务 → [Level 2 Hero-Zoom] McpServerDetailView
│   └── 账号额度雷达（默认充足优先 + 内联 Menu 自定义排序 + 交错生长柱图）
│       ├── 全部       → [Level 1] QuotasPortalView → [Level 2 Hero-Zoom] QuotaDetailSheet
│       └── 单账号卡片 → [Level 1 Hero-Zoom] QuotaDetailSheet
├── Tab 1: 额度 (QuotasTab) → [Level 1 Hero-Zoom] QuotaDetailSheet
├── Tab 2: 路由 (RoutingTab: 实时轨迹 / 网关管控)
│   ├── LiveRouteStage → TraceDetailView / CandidatePoolDetailView
│   ├── TraceStreamDetailView → TraceDetailView
│   └── GatewayControlSections → RoutingGroupDetailView / ProviderDetailView
└── Tab 3: 体检 (HealthTab) → McpServerDetailView
```

---

## 2. 核心模块职责

| 模块 | 职责 |
| --- | --- |
| `services/magpie_client.ts` | 封装 Magpie 远程 HTTP API 请求、鉴权与超时控制 |
| `services/normalizers.ts` | 原始 JSON 清洗、图标映射、增量轨迹合并（`mergeTraces`）与额度清洗 |
| `services/snapshot.ts` | `DashboardReader`：基于 `minExpiry` 的 O(1) 零分配全热快路径、O(1) `peek()` SWR 缓存、并发去重（`inflight`）、结构签名短路、分层 TTL |
| `utils/scoring.ts` | 4 维网关效能算法引擎、供应商亲和度评分、`sortQuotasByMode`、`groupQuotasByProvider`、`groupProvidersByVendor`、`computeTokenSpectrum`、`computeHeatmapSummary` |
| `utils/motion.ts` | `scheduleReveal` 40ms 量化波次动画调度器、统一弹簧/脉冲曲线缓存、`drawerTransition`、触觉反馈与 `reduceMotion` |
| `components/DashboardRootView.tsx` | 3 层 `routeStack` 逐级返回栈、交错后台预热（`trace`/`control`/`health`）与统一写操作调度 |
| `components/Primitives.tsx` | `DashboardSkeletonView`、`ProgressRing`、`QuotaProgressBar`、`AnimatedBarColumn`、`AnimatedChartReveal`、`AnimatedSpectrumBar`、`ActivityHeatmapGrid`、`StatTile`、`InlineBanner` |
| `components/LiveRouteStage.tsx` | 单时钟 3 相位光纤拓扑流（`LiveRouteTopologyFlow`）与 120Hz 合并优选池（`CandidateProviderPoolSection`） |
| `components/RoutingTab.tsx` | 实时轨迹与可复用的 `GatewayControlSections`（同厂商 120Hz 折叠供应商卡片） |
| `components/DetailViews.tsx` | 支持子级 `navigationDestination` 与 `zoomNamespace` 透传的全链路门户与深度详情页 |
| `components/Surface.tsx` | 深浅色自适应 `HeroGlassCard`、`SurfaceCard`、`Hairline`、`insetListRowProps` |
| `widgets/WidgetViews.tsx` | 三端桌面小组件（`SmallWidget`/`MediumWidget`/`LargeWidget`）与锁屏组件渲染视图 |

---

## 3. 分层缓存 TTL 与交错预热策略（`DashboardReader`）

| Scope | 核心接口与 TTL | 轮询 / 预热策略 |
| --- | --- | --- |
| `overview` | `state`(18s), `traffic`(8s), `usage`(20s), `savings`(60s), `providers`(60s), `quotas`(120s), `heatmap`(300s) | 全热命中 `minExpiry` O(1) 零分配返回；稳定后 `220ms`/`480ms`/`740ms` 交错预热 `trace`/`control`/`health` |
| `trace` | `trace`(1.2s 增量 `after=seq`), `state`(90s), `providers`(90s), `groups`(180s) | 流式进行中 `2.0s`；全部空闲自动降频至 `3.5s` |
| `quotas` | `quotas`(120s), `quotaHistory`(300s) | 支持单账号/批量并发（concurrency=3）强制刷新；支持 `QuotaSortMode` 持久化 |
| `control` | `state`(18s), `providers`(25s), `groups`(120s) | 写操作成功后自动 `invalidate()` 并触发小组件刷新 |
| `health` | `context`(120s), `mcp`(120s), `state`(60s) | 总览预热 + `HealthPortalView` 0ms SWR 直出 |
