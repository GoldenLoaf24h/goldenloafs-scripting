# 开发记忆（DEV_MEMORY）

> 本文件沉淀跨对话复用的工程事实、环境偏好、Scripting 平台踩坑记录与发布铁律。
> 仅记录**已验证**的规则与结论；新发现的坑点或偏好变更必须同步更新本文件。

---

## 1. 开发者环境与工作流偏好

- **主机环境**：原生 Windows（PowerShell），不使用 WSL2；网络环境为 Clash TUN + Tailscale（已由 Cloudflare Tunnel 全面迁移至 Tailscale Serve，iPhone 通过 Loon 接入 Tailscale）。
- **沟通风格**：始终使用简体中文，结论先行、严谨核查、避免空洞夸赞；不主动使用昵称。
- **工具链**：使用 GitHub 仓库 `GoldenLoaf24h/goldenloafs-scripting` 作为脚本源码 + 自动打包 + 云端知识库；优先通过 GitHub MCP 推送并触发 Actions 自动打包。
- **交付格式**：向用户提供 Scripting 导入用的 Raw 链接时，必须放在 `text` 代码块中，防止客户端点击触发 Google 搜索页（曾导致 `Content-Type: text/html; charset=GB2312` 下载失败）。

---

## 2. Scripting iOS（TSX / SwiftUI 桥接）核心踩坑与红线

### 2.1 列表展开动画跳帧根因与解法
- **现象**：在 SwiftUI `List` 内将每个可展开卡片渲染为独立 `List` 行时，点击展开会触发单元格重载与高度瞬间跳变，完全没有丝滑动画。
- **验证解法**：将整组可展开卡片放入**单个 `insetListRowProps()` 包裹的 `VStack`** 内，每个卡片使用 `SurfaceCard`，并在容器 `VStack` 上绑定 `animation={{ animation: Motion.disclosure(), value: expandedKey }}`，抽屉内容加 `transition={Motion.drawerTransition()}`，箭头用 `rotationEffect={open ? 180 : 0}`。该模式已统一落地于候选优选池（`CandidateProviderPoolSection`）、订阅额度同商分组（`QuotasTab`）与网关供应商同商分组（`GatewayControlSections`），实现 120Hz 弹簧展开/收起。

### 2.2 展开抽屉内禁止混用 `matchedTransitionSource` + `contextMenu` 与高危图表 API（v6.1.1 重大踩坑）
- **红线规范**：
  - 凡是位于动态抽屉内的子项按钮，**禁止挂接 `matchedTransitionSource`**；`zoomTransition(source)` 须在 `!source` 时返回 `undefined`，让抽屉子项走原生无风险转场（外层静态 Bento 门户卡片与非抽屉卡片继续享受双向 Hero-Zoom）。
  - `<Chart>` 禁用 `chartXSelection` 与 `RuleLineForLabelChart`。
  - `DashboardRootView` 在 `topDetail.kind === "quota"` 且来自额度 Tab 或 `quotasPortal` 时保持 `scope = "quotas"`，避免跳转中途切回 `"overview"` 触发重渲染；不在详情页挂动态 `key`。

### 2.3 严禁在 `navigationDestination` 内部再嵌套 `navigationDestination`（v6.1.3 录屏实证终极红线）
- **现象**：用户录屏实证，在 iOS 26（尤其是 Scripting 首页 `isHomeScreen` 模式）中，从总览 Bento 进入一级门户（如 `QuotasPortalView`，由根 `<List navigationDestination>` 推入）后，再点击抽屉里的账号触发二级 `navigationDestination` 时，iOS 26 SwiftUI 会**直接吞掉跳转（无响应）或推入空白死锁页并在数秒后触发看门狗退出**。
- **验证解法（v6.1.3）**：
  - **全应用只保留唯一一层根 `navigationDestination`**（负责 Level 0 → Level 1 双向 Hero-Zoom Push，如总览 → 订阅额度/实时路由/网关管控/健康体检/战报）。
  - **所有 Level 1 → Level 2 及 Level 2 → Level 3 门户下钻一律改用原生 `sheet`（`makeChildSheet(depth)`）**，并在 Sheet 内容外包裹 `<NavigationStack>` 与右上角 `完成` 按钮（同时支持下拉关闭）。
  - 关闭 Sheet 时严格弹出 `routeStack` 栈顶一层，**保留真正的逐级返回**，且底部门户页的滚动位置与已展开的提供商抽屉状态 100% 保留。

### 2.4 图表 / 圆环 / 进度条「从无到有」入场生长与 16ms ProMotion 波次调度
- **踩坑**：原生 `ProgressView` 不支持自定义弹性生长曲线；部分 Scripting 版本 `Animation` 链式 `.delay()` 兼容性不一致；首屏 20+ 个图表/条形图各自开独立 `setTimeout` 会引发频繁 React 提交风暴；若 `useEffect` 未在 `revealed` 后短路，排序切换或父级重渲染会反复重排入场定时器。
- **验证解法（v6.2.0 升级）**：
  - 进度条用 GPU 合成的双层 `Capsule`（`scaleEffect={{ x: displayed, y: 1, anchor: "leading" }}`），垂直柱状图用 `RoundedRectangle` + `scaleEffect={{ x: 1, y: displayed, anchor: "bottom" }}`，总览 Hero 使用零桥接开销的纯 SwiftUI `HeroSparkBars`（12 根微脉冲柱，取代重型 SwiftUI `<Chart>`），原生 `Chart` 用 `AnimatedChartReveal` 包裹，Token 光谱用 `AnimatedSpectrumBar`，28 天热力图用 `ActivityHeatmapGrid`。
  - **16ms ProMotion 量化波次调度器（`scheduleReveal`）**：`utils/motion.ts` 将入场延迟压缩到 16ms 波次桶（`16 + round(delayMs/16)*16`，封顶 128ms），并收紧 `Motion` 弹簧曲线（`heroSpring` 0.34/0.84、`chartGrow` 0.42/0.82、`tactile` 0.20/0.78、`metricRoll` 0.26s）。
  - **入场短路保护**：`ProgressRing`、`QuotaProgressBar`、`AnimatedBarColumn`、`AnimatedChartReveal`、`HeroSparkBars` 在 `useEffect` 首行执行 `if (revealed) return`，彻底杜绝排序/刷新的重复计时器开销。
  - **冷启动骨架屏（`DashboardSkeletonView`）**：仅在无磁盘缓存的首次冷启动时展示带 `Motion.energyPulse()` 呼吸透明度的玻璃骨架占位。

### 2.5 性能优化与功耗控制红线（v6.2.0 再降 50%+ 开销）
- **0ms 磁盘 SWR 冷启动秒开 & 小组件自动同步**：`utils/storage.ts` 新增 `loadOverviewCache` / `saveOverviewCache`（裁剪 `series`/`models`/`days`、12 小时 TTL），冷启动 0ms 瞬时渲染首屏，同时在后台静默拉新；每当 `overview`（`period === "today"`）拿到新鲜数据时自动调用 `saveWidgetSnapshot(buildWidgetPayload(...))` 刷新桌面小组件缓存，并通过 `lastWidgetSig` 签名去重在数据/末柱变化时触发 `requestWidgetReload(800)` 自动重载小组件时间线（v6.2.2）。
- **消除后台预热依赖循环（v6.2.0 关键 Bug 修复）**：`DashboardRootView` 后台预热 `useEffect` 严禁将 `readings` 放入依赖数组（此前会导致每次切片返回就中止并重建定时器风暴）；改用 `prefetchedKeys` `useRef<Set<string>>` + `overviewSettled` 布尔锁，并将预热阶梯压缩至 `60ms / 140ms / 240ms / 380ms`（含异步 `heatmap`）。
- **将 `/api/heatmap` 移出总览关键路径**：`DashboardReader` 拆分独立 `"heatmap"` 懒加载 scope，总览首屏不再等待历史热力图，缓存命中时自动附带；同时提高长周期切片 TTL（`usage` 25s、`providers` 90s、`quotas` 120s、`savings` 90s）提升 O(1) `minExpiry` 全热命中率。
- **O(1) 零分配全热缓存快路径 & 合并定时器**：`lastScopeSnapshot` 维护 `minExpiry` 直接返回原引用；`LiveRouteTopologyFlow` 单时钟 3 相位脉冲，**空闲时彻底停表（零唤醒）**；结构签名无变化时返回同一对象引用（`===`）。
- **副作用隔离**：`setReducedMotion`、`setIconRemoteConnection` 必须放在 `useEffect` 内，禁止写在组件渲染体中。

### 2.6 主页与桌面/锁屏小组件核心指标与柱状图同步规范（v6.2.1–v6.2.2）
- **核心三指标与首位层级**：用户明确要求 **消耗 Token 置首位主视觉**，费用与缓存率置于次级玻璃遥测条——主页 Hero 仪表舱、三端桌面小组件（Small/Medium/Large）及锁屏矩形小组件（`AccessoryRectangularWidget`）必须统一遵循「**首位：消耗 Token（配入/出拆解胶囊）→ 玻璃遥测条：今日费用（配已省/均费）+ 缓存率**」。
- **脉冲柱状图 100% 同步（v6.2.2）**：`WidgetViews.tsx` 中的 `SmartMiniPulseBars` 与主页 `HeroSparkBars` 必须保持完全一致的 **12 根切片算法与视觉参数**（`series.slice(-12)`、`cornerRadius={2.5}`、峰值阈值 `ratio >= 0.7`、透明度 `1 / 0.52 / 0.36`、空值 `3.5pt` 与活跃值 `Math.max(5, Math.round(ratio * height))`）；三端小组件分别采用 `SmallWidget` `height={32}`、`MediumWidget` `height={22}`、`LargeWidget` `height={34}`，避免矮槽把中等柱压成齐平色块。
- `WidgetSnapshotPayload` 新增可选字段 `todayTotalTokens?`、`todayCacheReadTokens?`、`todayInputTokens?`、`todayOutputTokens?`（保持可选以向后兼容旧缓存）。
- `SmallWidget` 禁止顶栏下方无约束 `<Spacer />` 留白；采用「顶栏状态 + 今日消耗 Token 与入/出胶囊 + `SmartMiniPulseBars` + 底部费用/缓存率玻璃条」紧凑四段布局。

### 2.7 Tailscale 连接与内网放行规范（v6.2.3）
- `utils/format.ts` 的 `isLocalHost()` 必须放行 Tailscale CGNAT IPv4 网段（`100.64.0.0/10`）、Tailscale IPv6 ULA（`[fd7a:115c:a1e0:...]`）与 `.ts.net` 域名，确保同时支持 `https://<host>.ts.net:3430/?k=<Key>` 与应急 `http://100.x.x.x:3430/?k=<Key>` 直连。

### 2.8 深浅色适配、视觉层次与数据字段核对
- 严禁在暗黑模式下硬编码亮色背景卡片，所有表面统一使用系统语义色与 `Surface.tsx` 封装组件。
- 总览页「账号额度雷达」默认按**充足优先**（`abundant`）排序，提供内联二级 `Menu` 支持 `充足优先 / 告急优先 / 置顶优先 / 名称排序` 实时切换并持久化到 `MagpieSettings.quotaSortMode`。
- `MagpieProviderEntry` 的计费字段为 `billingKind` / `billing`，账号用户名为 `account?.user`，Key 列表元素字段为 `keyList[].name` / `masked` / `on` / `rest`。

### 2.9 详情页轻量图表与稳定绑定（v6.1.2）
- 详情页 45 天余量走势采用纯 SwiftUI `HStack` + `RoundedRectangle` 柱条（最多 20 根），避免高危图表桥接死锁。
- 每个 Tab 的根 `<List>` 始终稳定传入 `navigationDestination` 对象，仅通过 `isPresented: activeTab === tabId && routeStack.length > 0` 控制显隐。

---

## 3. GitHub MCP 与 CI 打包注意事项

- **延迟工具加载**：在部分会话中 GitHub MCP 工具属于 deferred tools，必须先通过 `retriever:expand_tools` 展开 `push_files` / `get_file_contents` / `list_commits` 后再调用。
- **避免分支 push 冲突与验证打包**：推送 `scripts/magpie-dashboard/**` 触发 `pack-magpie.yml` 后，等待 ~12–15 秒并调用 `list_commits` 确认 `chore(dist): auto-pack ... [skip ci]` 已落地，再推送 `docs/`、`memory/`、`logs/`，防止与 `github-actions[bot]` 发生 non-fast-forward 冲突；若偶发 GitHub webhook 未触发，微调 `script.json` 再次推送即可触发打包。
