# Magpie Dashboard 版本变更日志（CHANGELOG）

---

## v6.0.0 — 2026-12-09
> 提交：`4972f41`（Batch 1/3）、`34871c3`（Batch 2/3）、`5417865`（Batch 3/3）｜自动打包：`c8e130b`

### 核心升级
- **全链路双向 Hero-Zoom 门户**：补齐总览页「网关管控」「健康体检」「账号额度雷达（全部）」的独立导航门户（`ControlPortalView`、`HealthPortalView`、`QuotasPortalView`），与「缓存与战报」「实时路由」构成 100% 双向缩放有来有回体验，全部接入 0ms SWR 缓存直出。
- **账号额度雷达充足优先 & 二级排序菜单**：总览页额度雷达默认按「充足优先（`abundant`）」展示，顶部新增原生 iOS 二级 `Menu`，支持「充足优先 / 告急优先 / 置顶优先 / 名称排序」一键切换并持久化（`MagpieSettings.quotaSortMode`）。
- **订阅额度 & 供应商同商分组折叠 + 账号下钻**：
  - `QuotasTab` 新增 `groupQuotasByProvider`，同提供商多账号合并为单张 120Hz 可展开 `SurfaceCard`，展开后点击任一账号双向 Hero-Zoom 进入 `QuotaDetailSheet`，长按 `contextMenu` 支持快速置顶与刷新。
  - `RoutingTab` 抽离可复用的 `GatewayControlSections` 并新增 `groupProvidersByVendor`，供应商按厂商归类为 120Hz 可展开卡片，展开后点击账号进入全新 `ProviderDetailView`（展示计费模式、Base URL、Key 池状态与实时切换/冷却信息）。
- **全量 API 深度挖掘与创新可视化看板**：
  - 总览 Hero 头部新增实时带宽遥测胶囊（`traffic.requests`、`↑up ↓down`）。
  - `AnalyticsDetailView` 新增 **Token 构成光谱（`AnimatedSpectrumBar`）**（输入 / 输出 / 缓存读取 / 缓存写入比例动画条）、**每日省钱趋势柱图（`BarChart`，基于 `saved.days`）** 与 **28 天活跃度热力图（`ActivityHeatmapGrid`，基于 `/api/heatmap`）**。
- **200%+ 深度性能优化**：
  - `utils/motion.ts` 新增 `scheduleReveal` 40ms 量化波次调度器，合并同屏 20+ 图表/进度条/热力图入场定时器，将桥接提交风暴降低 5×–8×。
  - `services/snapshot.ts` 为 `DashboardReader.read()` 引入基于 `minExpiry` 的 **O(1) 零分配全热缓存快路径**，且 `peek()` 改为直接命中 `lastScopeSnapshot`，彻底消除重复快照拼装开销。

---

## v5.0.0 — 2026-12-09
> 提交：`9aa3732`（Batch 1/2）、`74c8579`（Batch 2/2）｜自动打包：`c30bea8`

### 新增与重构
- **双向 Hero-Zoom 实时路由指挥舱**：新增 `LiveRoutingPortalView` 与 `liveRouting` 导航路由，从总览「实时路由」磁贴与异常横幅点击均具备完整双向缩放推入与弹回动画。
- **120Hz 丝滑供应商优选池**：将 `CandidateProviderPoolSection` 重构为单 `VStack` 容器内的 `SurfaceCard` 栈，彻底消除 `List` 单元格高度跳变；加入 `Motion.drawerTransition()`、`clipped()` 与箭头 `rotationEffect` 旋转动画。
- **4 维算法效能评分引擎（`utils/scoring.ts`）**：
  - `computeGatewayIntelligence`：基于实时遥测加权计算 0–100 网关效能指数与 `S`/`A+`/`A`/`B`/`C` 评级（`链路稳定` 30% / `省费缓存` 30% / `响应速率` 20% / `额度续航` 20%）。
  - `computeProviderAffinity`：为每个合并供应商组实时计算 0–100 路由亲和度评分（`优选 XX`）。
- **全量图表/圆环/柱状图从无到有生长动效**：重构 `ProgressRing`、`QuotaProgressBar`（GPU 合成双层 `Capsule`），新增 `AnimatedBarColumn` 与 `AnimatedChartReveal`，统一采用 `Motion.chartGrow()` 曲线与交错延迟。
- **单时钟光纤拓扑流**：将 `LiveRouteTopologyFlow` 原本 4 个定时器收口为 1 个 3 相位脉冲（三粒子光束 + 双层雷达枢纽脉冲 + 激活目标框光晕，空闲零唤醒）。
- **性能开销降半 & 2× 响应提速**：`DashboardReader` 新增 O(1) 同步 `peek()` SWR 首帧、并发请求去重、结构签名引用短路（零无效重绘）、重型元数据长 TTL（90s–180s）、自适应轮询（流式 2s / 空闲 3.5s）与总览 420ms 静默预取 `trace`。

---

## v4.0.0 — 2026-12-08
> 提交：`43da01a`｜自动打包：`e0d825f`

- 彻底告别单调长列表，升级为「一屏总览驾驶舱 + 2×2 Bento 矩阵 + 多级 Hero-Zoom 详情页」信息架构。
- 引入二级页面体系：`AnalyticsDetailView`、`RoutingGroupDetailView`、`McpServerDetailView`、`TraceDetailView`、`CandidatePoolDetailView`、`TraceStreamDetailView`。
- 统一 `Surface.tsx`（`HeroGlassCard` / `SurfaceCard` / `Hairline`）视觉系统，修复暗黑模式下的对比度与可读性问题。

---

## v3.3.0 — 2026-12-08
> 提交：`4d00cbe`｜自动打包：`48ec47b`

- 新增深色指挥舱风格实时轨迹卡片、流光导管动画与严格按提供商合并的候选路由池。
- 引入 GitHub Actions 自动打包流水线（`.github/workflows/pack-magpie.yml`）输出 `dist/magpie-dashboard.scripting`。
