# 开发记忆（DEV_MEMORY）

> 本文件沉淀跨对话复用的工程事实、环境偏好、Scripting 平台踩坑记录与发布铁律。
> 仅记录**已验证**的规则与结论；新发现的坑点或偏好变更必须同步更新本文件。

---

## 1. 开发者环境与工作流偏好

- **主机环境**：原生 Windows（PowerShell），不使用 WSL2；网络环境为 Clash TUN + 校园网兼容。
- **沟通风格**：始终使用简体中文，结论先行、严谨核查、避免空洞夸赞；不主动使用昵称。
- **工具链**：使用 GitHub 仓库 `GoldenLoaf24h/goldenloafs-scripting` 作为脚本源码 + 自动打包 + 云端知识库；优先通过 GitHub MCP 推送并触发 Actions 自动打包。
- **交付格式**：向用户提供 Scripting 导入用的 Raw 链接时，必须放在 `text` 代码块中，防止客户端点击触发 Google 搜索页（曾导致 `Content-Type: text/html; charset=GB2312` 下载失败）。

---

## 2. Scripting iOS（TSX / SwiftUI 桥接）核心踩坑与红线

### 2.1 列表展开动画跳帧根因与解法
- **现象**：在 SwiftUI `List` 内将每个可展开卡片渲染为独立 `List` 行时，点击展开会触发单元格重载与高度瞬间跳变，完全没有丝滑动画。
- **验证解法**：将整组可展开卡片放入**单个 `insetListRowProps()` 包裹的 `VStack`** 内，每个卡片使用 `SurfaceCard`，并在容器 `VStack` 上绑定 `animation={{ animation: Motion.disclosure(), value: expandedKey }}`，抽屉内容加 `transition={Motion.drawerTransition()}` 与 `clipped={true}`，箭头用 `rotationEffect={open ? 180 : 0}`。该模式已统一落地于候选优选池（`CandidateProviderPoolSection`）、订阅额度同商分组（`QuotasTab`）与网关供应商同商分组（`GatewayControlSections`），实现 120Hz 弹簧展开/收起，且展开后点击子账号可直接 Hero-Zoom 下钻至 `QuotaDetailSheet` 或 `ProviderDetailView`。

### 2.2 全链路双向 Hero-Zoom 转场（有来有回）
- **现象**：从总览页点击 Bento 磁贴或「全部」若只是 `setActiveTab(...)` 切换底部 Tab，是硬切，没有任何推入或弹回动画。
- **验证解法**：为总览所有入口建立独立 `NavigationStack` 门户路由（`analytics` -> `AnalyticsDetailView`、`liveRouting` -> `LiveRoutingPortalView`、`control` -> `ControlPortalView`、`health` -> `HealthPortalView`、`quotas` -> `QuotasPortalView`），源卡片加 `matchedTransitionSource={{ namespace: zoomNamespace, id: sourceId }}`，目标页加 `navigationTransition={{ type: "zoom", namespace: zoom, sourceID: detail.source }}`。所有门户同时接收 0ms SWR 缓存快照，进入与手势返回均丝滑且零白屏。

### 2.3 图表 / 圆环 / 进度条「从无到有」入场生长与波次调度
- **踩坑**：原生 `ProgressView` 不支持自定义弹性生长曲线；部分 Scripting 版本 `Animation` 链式 `.delay()` 兼容性不一致；此外，首屏 20+ 个图表/条形图各自开独立 `setTimeout` 会引发频繁 React 提交风暴。
- **验证解法**：
  - 进度条用 GPU 合成的双层 `Capsule`（`scaleEffect={{ x: displayed, y: 1, anchor: "leading" }}`），垂直柱状图用 `RoundedRectangle` + `scaleEffect={{ x: 1, y: displayed, anchor: "bottom" }}`，原生 `Chart` 用 `AnimatedChartReveal` 包裹，Token 光谱用 `AnimatedSpectrumBar`，28 天热力图用 `ActivityHeatmapGrid`。
  - **40ms 量化波次调度器（`scheduleReveal`）**：`utils/motion.ts` 将所有入场延迟统一量化到 40ms 波次桶（`32 + round(delayMs/40)*40`，封顶 320ms），同波次所有组件共享单个 timer 合并提交，将首屏定时器与桥接提交次数压缩 5×–8×。

### 2.4 性能优化与功耗控制红线（v6.0.0 达成 200%+ 性能跃升）
- **O(1) 零分配全热缓存快路径**：`DashboardReader.read()` 在 `lastScopeSnapshot` 上维护 `minExpiry`；当所有切片均未过期时直接返回缓存对象引用，零对象分配、零签名重算；`peek()` 直接 `O(1)` 命中 `lastScopeSnapshot.get(scopeKey)`。
- **合并定时器**：禁止同屏多子组件各自开 `setInterval`。`LiveRouteTopologyFlow` 单时钟 3 相位脉冲，**空闲时彻底停表（零唤醒）**。
- **结构签名短路**：轮询计算各接口轻量签名（如 `traceSignature`），数据无实质变化时直接返回**完全相同的 `DashboardSnapshot` 对象引用（`===`）**，零重绘。
- **并发请求去重与分级 TTL**：`inflight` Map 合并重复请求；`trace` 轮询期间重型元数据（`state`/`providers` 90s、`groups` 180s）长缓存，2s 轮询只打轻量 `/api/trace`；无流式请求自动降频至 3.5s。
- **静默预取**：总览加载稳定后 420ms 在后台预热 `trace` 缓存，使点击「实时路由」0ms 出图。
- **副作用隔离**：`setReducedMotion`、`setIconRemoteConnection` 必须放在 `useEffect` 内，禁止写在组件渲染体中。

### 2.5 深浅色适配、视觉层次与 iOS 适人交互
- 严禁在暗黑模式下硬编码亮色背景卡片，所有表面统一使用系统语义色与 `Surface.tsx` 封装组件。
- 采用「一屏总览驾驶舱 + 多级 Hero-Zoom 门户 + 同商可折叠卡片下钻」架构，禁止平铺超长列表。
- 总览页「账号额度雷达」默认按**充足优先**（`abundant`）排序，提供内联二级 `Menu` 支持 `充足优先 / 告急优先 / 置顶优先 / 名称排序` 实时切换并持久化到 `MagpieSettings.quotaSortMode`。
- 关键卡片统一提供原生 iOS `contextMenu` 长按快捷菜单（置顶、单账号刷新、启用/禁用、进入详情）与分级触觉反馈（`Haptics`）。

### 2.6 数据模型字段核对提醒
- `MagpieProviderEntry` 的计费字段为 `billingKind` / `billing`，账号用户名为 `account?.user`，Key 列表元素字段为 `keyList[].name` / `masked` / `on` / `rest`（勿误写为 `kind` / `quota` / `label` / `mask`）。

---

## 3. GitHub MCP 与 CI 打包注意事项

- **延迟工具加载**：在部分会话中 GitHub MCP 工具属于 deferred tools，必须先通过 `retriever:expand_tools` 展开 `push_files` / `get_file_contents` / `list_commits` 后再调用。
- **批量推送策略**：单次 `push_files` 修改文件较多时（>5 个大文件），建议拆分为 2–3 批提交，避免单次 payload 过大；确认最后一笔提交后等待 ~10–15 秒，调用 `list_commits` 验证 `github-actions[bot]` 的 `chore(dist): auto-pack ... [skip ci]` 已落地。
- **工作流触发路径**：`.github/workflows/pack-magpie.yml` 监听 `scripts/magpie-dashboard/**`；更新 `docs/`、`memory/`、`logs/` 不会误触无效打包。
