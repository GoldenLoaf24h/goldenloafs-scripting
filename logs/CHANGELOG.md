# Magpie Dashboard 版本变更日志（CHANGELOG）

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
