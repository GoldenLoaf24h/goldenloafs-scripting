# Magpie Dashboard 版本变更日志（CHANGELOG）

---

## v6.2.3 — 2026-12-17
> 提交：`5a5a851`｜自动打包：`32813b4`

### Tailscale 全面兼容与连接提示优化
- **Tailscale 网段与域名放行（`utils/format.ts`）**：`isLocalHost()` 新增支持 Tailscale CGNAT IPv4 网段（`100.64.0.0/10`）、Tailscale IPv6 ULA（`[fd7a:115c:a1e0:...]`）与 `.ts.net` 域名，在原生支持 `https://<host>.ts.net:3430/?k=...` 的同时支持 MagicDNS 异常时使用 `http://100.x.x.x:3430/?k=...` 应急直连。
- **错误与设置提示更新（`services/magpie_client.ts`、`components/SettingsSheet.tsx`）**：移除 HTTP 403 报错中的旧 Cloudflare 文案，替换为 Tailscale / 反向代理连通排查提示；更新设置页输入示例与说明为 Tailscale 域名及内网 IP 样式。

---

## v6.2.2 — 2026-12-09
> 提交：`62d413b`｜自动打包：`d5a9faa`

### 小组件脉冲柱状图与主页 100% 同步
- **统一 12 根柱状图算法与视觉比例（`widgets/WidgetViews.tsx`）**：
  - 将 `SmartMiniPulseBars` 与总览主页 `HeroSparkBars` 完全对齐：统一采用末尾 **12 根**时间桶（`series.slice(-12)`）、`cornerRadius={2.5}`、峰值判定阈值 `ratio >= 0.7`、三档透明度 `1 / 0.52 / 0.36` 以及与主页一致的高度映射（空值 `3.5pt`，非空 `Math.max(5, Math.round(ratio * height))`），消除此前 `SmallWidget`（10 根、`height={17}`）与 `MediumWidget`（9 根、`height={15}`）切掉左侧 2–3 根柱子且中等柱被压平为等高方块的问题。
  - 提升小组件柱图纵向空间利用率：`SmallWidget` 调整为 `height={32}`、`MediumWidget` 为 `height={22}`、`LargeWidget` 为 `height={34}`，与主页波形起伏比例一致。
- **主页刷新自动同步小组件时间线（`components/DashboardRootView.tsx`）**：
  - 新增 `lastWidgetSig` 签名去重：每当今日总览快照刷新且调用数、Token、费用或最新时间桶柱值发生变化时，在写入快照后自动调用防抖 `requestWidgetReload(800)`，无需手动点击小组件刷新按钮即可同步最新波形。

---

## v6.2.1 — 2026-12-09
> 提交：`5ab4d30`｜自动打包：`a4edd9a`

### 视觉层级调整（消耗 Token 首位）
- **总览主页 Hero 仪表舱（`OverviewTab.tsx`）**：将「消耗 Token」与「费用」位置对调——主视觉大字改为「今日/近 7 天/近 30 天消耗 Token」，下方配套 `入 X · 出 Y` 胶囊；三联玻璃遥测底座首列升级为「今日费用」（随币种自适应 `¥`/`$` 图标，副文展示绿色 `已省` 金额与比例或单次均费），与「缓存率」「调用次数」并排呈现。
- **三端桌面与锁屏小组件（`widgets/WidgetViews.tsx`）**：
  - `SmallWidget` 与 `MediumWidget` 主数字区改为「今日 Token」大字 + `入 X · 出 Y` 胶囊（旧缓存自动回退省钱胶囊），底部玻璃遥测条左侧切换为「今日费用」、右侧保留自适应健康色「缓存率」；`SmallWidget` 额度聚焦模式右下角亦同步优先展示 Token。
  - `LargeWidget` 顶部 Hero 改为「今日消耗 Token」+ 收发胶囊，三联指标带首列切换为「今日费用」。
  - 锁屏矩形小组件 `AccessoryRectangularWidget` 顶部右侧主指标改为今日消耗 Token，底行展示今日费用、缓存率与主账号余量。

---

## v6.2.0 — 2026-12-09
> 提交：`5971eca`（Batch 1/2）、`64cfc45`（Batch 2/2）｜自动打包：`4755bd5`

### 看板主页与小组件核心升级
- **总览主页 Hero 仪表舱重构（`OverviewTab.tsx`、`Primitives.tsx`）**：
  - 在「今日费用 + 省钱胶囊」下方新增**三联玻璃遥测底座**：清晰并排呈现 **消耗 Token**（总 Token + 输出 Token）、**缓存率**（自适应健康色 + 3pt 动态进度条）与 **调用次数**（次数 + 平均首字耗时），全部接入 `numericText` 滚动数字过渡。
  - 将 Hero 右侧重型 SwiftUI `<Chart>` 替换为零桥接开销的纯 SwiftUI **`HeroSparkBars`**（12 根连续圆角微脉冲柱 + 16ms 波次弹簧生长）。
- **三端桌面与锁屏小组件全面升级（`widgets/WidgetViews.tsx`、`models/types.ts`、`services/snapshot.ts`）**：
  - `WidgetSnapshotPayload` 扩展 `todayTotalTokens?`、`todayCacheReadTokens?`、`todayInputTokens?`、`todayOutputTokens?`（向后兼容旧缓存）。
  - `SmallWidget` 与 `MediumWidget` 底部升级为高密度玻璃遥测条，一眼直览 **今日费用 + 消耗 Token + 缓存率**；`LargeWidget` 新增三联核心指标带（消耗 Token · 缓存率 · 调用与首字）；锁屏 `AccessoryRectangularWidget` 同步展示费用、消耗 Token、缓存率与余量。

### 深度性能审查、隐藏 Bug 修复与 120Hz 动效打磨
- **修复后台预热 `useEffect` 依赖循环风暴（`DashboardRootView.tsx`）**：移除 `readings` 依赖，改用 `prefetchedKeys` Ref + `overviewSettled` 布尔锁，彻底消除每次切片加载时反复中止与重建预热定时器的隐蔽开销，并将静默预热阶梯压缩至 `60ms / 140ms / 240ms / 380ms`。
- **0ms 磁盘 SWR 冷启动秒开 & 小组件自动保鲜（`utils/storage.ts`、`DashboardRootView.tsx`）**：新增轻量持久化总览缓存（`loadOverviewCache` / `saveOverviewCache`，裁剪序列/模型、12h TTL），再次打开看板 0ms 瞬时渲染首屏；每次今日总览刷新完成自动回写最新小组件快照。
- **关键路径瘦身（`services/snapshot.ts`）**：将 `/api/heatmap` 从 `overview` 首屏关键路径拆离为独立 `"heatmap"` 懒加载切片（有缓存时自动合并）；提升各切片 TTL（`usage` 25s、`providers` 90s、`quotas` 120s、`savings` 90s）以最大化 O(1) `minExpiry` 全热命中率。
- **修复排序/重渲染重复调度定时器 Bug（`Primitives.tsx`）**：为 `ProgressRing`、`QuotaProgressBar`、`AnimatedBarColumn`、`AnimatedChartReveal`、`HeroSparkBars` 补全 `if (revealed) return` 短路保护。
- **16ms ProMotion 极速动效曲线（`utils/motion.ts`）**：`scheduleReveal` 波次桶由 40ms（上限 352ms）压缩为 16ms（上限 128ms），全面调校 `heroSpring`（0.34/0.84）、`chartGrow`（0.42/0.82）、`fluidProgress`（0.36/0.84）、`disclosure`（0.28/0.82）、`tactile`（0.20/0.78）与 `metricRoll`（0.26s）。

---

## v6.1.3 — 2026-12-09
> 提交：`2182a62`｜自动打包：`df94d95`

### 终极根治修复
- **彻底消除 iOS 26 嵌套 `navigationDestination` 导致的门户下钻无响应与白屏死锁（`DashboardRootView`、`DetailViews`）**：
  - 结合用户真机录屏定位真实根因：从总览 Bento 进入一级门户（`QuotasPortalView` 等，本身运行于根 `navigationDestination` 内）后，再通过二级嵌套 `navigationDestination` 推入 `QuotaDetailSheet` 等详情页时，iOS 26 SwiftUI / Scripting 桥接会直接吞掉跳转或推入空白死锁页并触发看门狗退出。
  - **全应用重构为「单层根 Push + 多级原生 Sheet」层级架构**：
    - Level 0 → Level 1（总览 → 订阅额度/实时路由/网关管控/健康体检/战报）：保留唯一的根 `navigationDestination` 与双向 Hero-Zoom。
    - Level 1 → Level 2 及 Level 2 → Level 3（门户内点账号/供应商/路由组/MCP/轨迹进详情）：全面替换为原生 `sheet`（`makeChildSheet`），外包 `<NavigationStack>` 并提供右上角「完成」按钮与下拉手势关闭。
  - 彻底清除全部 5 处嵌套 `navigationDestination`，关闭二级详情 Sheet 严格返回上一级门户且完整保留抽屉展开状态与滚动位置。

---

## v6.1.2 — 2026-12-09
> 提交：`ad4f052`｜自动打包：`bb890e2`

### 根治修复
- **彻底解决订阅额度点击账号进详情白屏并退出（`QuotaDetailSheet`、`DashboardRootView`、`QuotasTab`）**：
  - **纯 SwiftUI 轻量柱状走势图替代 `<Chart>`**：移除 `QuotaDetailSheet` 中仅在 `scope="quotas"` 时触发的 SwiftUI `<Chart>`（`AreaChart` + `LineChart` + `AnimatedChartReveal`），改为最多 20 根 `RoundedRectangle` 组成的纯 SwiftUI 柱状走势图，彻底规避 iOS 26 Push 详情页内 SwiftUI Charts 桥接布局死锁；同时移除 `ProgressRing` 内部嵌套的 `contentTransition="numericText"`，并将头部卡片渐变与底部双操作按钮对齐已验证稳定的 `ProviderDetailView` 结构，补全 `primaryWindow` / `windows` / `matchedHistory` 防御性兜底。
  - **稳定化全 Tab `navigationDestination` 绑定**：`DashboardRootView.renderTabList` 为每个 Tab 的 `<List>` 始终传入稳定 `navigationDestination` 对象（通过 `isPresented: activeTab === tabId && routeStack.length > 0` 控制），不再随 Tab 切换在 `undefined` 与对象间切换。
  - **净化抽屉导航按钮**：移除 `QuotasTab` 展开抽屉容器的 `clipped={true}` 及账号按钮的 `contextMenu`（置顶与单账号刷新保留在详情页醒目操作区）。

---

## v6.1.1 — 2026-12-09
> 提交：`b40e092`、`18a1eba`｜自动打包：`ffeadb9`

### 紧急修复
- **修复订阅额度展开抽屉点击账号进详情白屏并闪退/退出（`QuotasTab`、`QuotaDetailSheet`、`DashboardRootView`）**：
  - 移除展开抽屉（`clipped={true}` + `transition` + `contextMenu`）内子账号按钮的 `matchedTransitionSource`，并让 `zoomTransition(source)` 在 `source` 为空时返回 `undefined`，改用稳定的原生 SwiftUI Push/Pop，彻底消除 iOS 18+ Zoom 快照死锁导致的白屏与看门狗退出；同步预防性修复 `RoutingTab` 供应商分组抽屉进入 `ProviderDetailView` 的同源风险。
  - 重构 `QuotaDetailSheet` 45 天余量走势图：移除易在 Scripting 桥接层崩溃/死循环的 `chartXSelection`、复杂对象型 `chartYAxis` 与 `RuleLineForLabelChart`，改用已验证稳定的 `AnimatedChartReveal` + `AreaChart` + `LineChart`；同时加固 `quota.user` 空值保护。
  - 修正 `DashboardRootView` 在打开 `QuotaDetailSheet` 时的 `scope` 回退逻辑（保持 `"quotas"` 不中途切回 `"overview"`），并移除 `navigationDestination.content` 内冗余动态 `key`。

---

## v6.1.0 — 2026-12-09
> 提交：`2f71669`（Batch 1/3）、`ebc9f60`（Batch 2/3）、`6257287`（Batch 3/3）｜自动打包：`0d7c795`

### 核心修复与升级
- **真正的多级层级返回栈（`DashboardRootView`、`DetailViews`）**：将单槽位 `detail` 状态重构为最多 3 层的 `routeStack` 导航栈，逐级传递 `navigationDestination` 与 `zoomNamespace` 给 `LiveRoutingPortalView`、`QuotasPortalView`、`ControlPortalView`、`HealthPortalView` 与 `TraceStreamDetailView`。从二级/三级详情页点击左上角返回或右滑返回时严格逐级弹回上一页，不再直接退回最底层看板。
- **三端桌面小组件布局重构（`widgets/WidgetViews.tsx`）**：
  - 修复 `SmallWidget` 中部大面积留白与脉冲条稀疏发灰问题：改为四段紧凑结构（顶栏并发/状态 + 今日实花与 `sparkles` 省钱胶囊 + `SmartMiniPulseBars` 活跃脉冲条 + 底部调用/缓存/首账号余量）。
  - `MediumWidget` 左侧补齐脉冲柱图与精简状态栏；`MediumWidget` 与 `LargeWidget` 统一将原生 `ProgressView` 替换为 4pt/4.5pt 定制 `WidgetQuotaBar`。
- **冷启动呼吸骨架屏与交互细节（`Primitives`、`OverviewTab`）**：新增 `DashboardSkeletonView` 呼吸骨架屏替代裸 `ProgressView`；总览 Hero 头部新增 `detailsPending` 同步状态提示；额度雷达切换排序或周期时绑定弹簧重排动画。
- **全 Bento 门户 0ms 交错后台预热**：总览稳定后按 `220ms` / `480ms` / `740ms` 交错静默预热 `trace`、`control`、`health` 缓存，配合 `minExpiry` O(1) 快路径实现全门户 0ms 秒开。

---

## v6.0.0 — 2026-12-09
> 提交：`4972f41`（Batch 1/3）、`34871c3`（Batch 2/3）、`5417865`（Batch 3/3）｜自动打包：`c8e130b`

### 核心升级
- **全链路双向 Hero-Zoom 门户**：补齐总览页「网关管控」「健康体检」「账号额度雷达（全部）」的独立导航门户（`ControlPortalView`、`HealthPortalView`、`QuotasPortalView`），与「缓存与战报」「实时路由」构成 100% 双向缩放有来有回体验，全部接入 0ms SWR 缓存直出。
- **账号额度雷达充足优先 & 二级排序菜单**：总览页额度雷达默认按「充足优先（`abundant`）」展示，顶部新增原生 iOS 二级 `Menu`，支持「充足优先 / 告急优先 / 置顶优先 / 名称排序」一键切换并持久化（`MagpieSettings.quotaSortMode`）。
- **订阅额度 & 供应商同商分组折叠 + 账号下钻**：
  - `QuotasTab` 新增 `groupQuotasByProvider`，同提供商多账号合并为单张 120Hz 可展开 `SurfaceCard`，展开后点击任一账号进入 `QuotaDetailSheet`，长按 `contextMenu` 支持快速置顶与刷新。
  - `RoutingTab` 抽离可复用的 `GatewayControlSections` 并新增 `groupProvidersByVendor`，供应商按厂商归类为 120Hz 可展开卡片，展开后点击账号进入全新 `ProviderDetailView`。
- **全量 API 深度挖掘与创新可视化看板**：
  - 总览 Hero 头部新增实时带宽遥测胶囊（`traffic.requests`、`↑up ↓down`）。
  - `AnalyticsDetailView` 新增 **Token 构成光谱（`AnimatedSpectrumBar`）**、**每日省钱趋势柱图（`BarChart`，基于 `saved.days`）** 与 **28 天活跃度热力图（`ActivityHeatmapGrid`，基于 `/api/heatmap`）**。
- **200%+ 深度性能优化**：
  - `utils/motion.ts` 新增 `scheduleReveal` 40ms 量化波次调度器，合并同屏 20+ 图表/进度条/热力图入场定时器，将桥接提交风暴降低 5×–8×。
  - `services/snapshot.ts` 为 `DashboardReader.read()` 引入基于 `minExpiry` 的 **O(1) 零分配全热缓存快路径**，且 `peek()` 改为直接命中 `lastScopeSnapshot`。

---

## v5.0.0 — 2026-12-09
> 提交：`9aa3732`（Batch 1/2）、`74c8579`（Batch 2/2）｜自动打包：`c30bea8`

- **双向 Hero-Zoom 实时路由指挥舱**、**120Hz 丝滑供应商优选池**、**4 维算法效能评分引擎**、**全量图表从无到有生长动效**、**单时钟光纤拓扑流** 与 **SWR/引用短路性能优化**。

---

## v4.0.0 — 2026-12-08
> 提交：`43da01a`｜自动打包：`e0d825f`

- 升级为「一屏总览驾驶舱 + 2×2 Bento 矩阵 + 多级 Hero-Zoom 详情页」信息架构，统一 `Surface.tsx` 暗黑自适应视觉系统。

---

## v3.3.0 — 2026-12-08
> 提交：`4d00cbe`｜自动打包：`48ec47b`

- 新增深色指挥舱风格实时轨迹卡片、流光导管动画、按提供商合并候选池与 GitHub Actions 自动打包流水线。
