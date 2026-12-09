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
- **验证解法**：将整组可展开卡片放入**单个 `insetListRowProps()` 包裹的 `VStack`** 内，每个卡片使用 `SurfaceCard`，并在容器 `VStack` 上绑定 `animation={{ animation: Motion.disclosure(), value: expandedKey }}`，抽屉内容加 `transition={Motion.drawerTransition()}` 与 `clipped={true}`，箭头用 `rotationEffect={open ? 180 : 0}`。实测可实现 120Hz 弹簧展开/收起。

### 2.2 双向 Hero-Zoom 转场（有来有回）
- **现象**：从总览页点击「实时路由」若只是 `setActiveTab(2)` 切换底部 Tab，是硬切，没有任何推入或弹回动画。
- **验证解法**：为「实时路由」建立独立的 `NavigationStack` 二级路由（`{ kind: "liveRouting"; source: string }` -> `LiveRoutingPortalView`），源按钮加 `matchedTransitionSource={{ namespace: zoomNamespace, id: "overview-live-routing" }}`，目标页加 `navigationTransition={{ type: "zoom", namespace: zoom, sourceID: detail.source }}`。进入与手势返回均有完整双向缩放过渡。

### 2.3 图表 / 圆环 / 进度条「从无到有」入场生长
- **踩坑**：原生 `ProgressView` 不支持自定义弹性生长曲线；且部分 Scripting 版本 `Animation` 链式 `.delay()` 兼容性不一致。
- **验证解法**：
  - 进度条改用 GPU 合成的双层 `Capsule`（底轨 + 前景条），前景条通过 `scaleEffect={{ x: displayed, y: 1, anchor: "leading" }}` 驱动。
  - 垂直柱状图使用 `RoundedRectangle` + `scaleEffect={{ x: 1, y: displayed, anchor: "bottom" }}`。
  - 原生 `Chart` 用 `AnimatedChartReveal` 容器包一层 `scaleEffect={{ x: 1, y: revealed ? 1 : 0.08, anchor: "bottom" }}` + `opacity`。
  - 所有组件内部统一用 `useState(false)` + `useEffect(() => setTimeout(() => setRevealed(true), 32 + delayMs))` 触发 `Motion.chartGrow()`（`response: 0.64, dampingFraction: 0.78`），确保跨 iOS 版本 100% 稳定触发交错生长。

### 2.4 性能优化与功耗控制红线（开销降低 >50%、响应翻倍）
- **合并定时器**：禁止在同屏多个子组件各自开 `setInterval`。`LiveRouteTopologyFlow` 将原本 4 个定时器收口为单时钟 3 相位脉冲，且**空闲时彻底停表（零唤醒）**。
- **O(1) 同步 SWR 首帧**：`DashboardReader.peek(scope, settings)` 在 Tab 切换或 Hero-Zoom 推入瞬间同步返回共享子缓存，消除白屏/转圈，后台再增量刷新。
- **结构签名短路**：轮询计算各接口的轻量签名（如 `traceSignature`），若数据无实质变化直接返回**完全相同的 `DashboardSnapshot` 对象引用（`===`）**，React `setReadings` 判定引用相等后零重绘。
- **并发请求去重与分级 TTL**：`inflight` Map 合并重复请求；`trace` 轮询期间将重型元数据（`state`/`providers` 90s、`groups` 180s）长缓存，2s 轮询只打轻量 `/api/trace`；无流式请求时自动降频至 3.5s。
- **静默预取**：总览加载稳定后 420ms 在后台预热 `trace` 缓存，使点击「实时路由」0ms 出图。
- **副作用隔离**：`setReducedMotion`、`setIconRemoteConnection` 必须放在 `useEffect` 内，禁止写在组件渲染体中。

### 2.5 深浅色适配与视觉层次
- 严禁在暗黑模式下硬编码亮色背景卡片（如纯白卡片导致浅灰文字不可读，v3.2 曾出现此问题）。所有表面必须使用系统语义色（`secondarySystemGroupedBackground`、`label`、`secondaryLabel`）与 `Surface.tsx` 封装的 `HeroGlassCard` / `SurfaceCard`。
- 禁止用一长串平铺列表迫使用户无限下拉：采用「一屏总览驾驶舱 + 多级 Hero-Zoom 二级/三级菜单」架构，进首页即可直观掌握全貌。
- 候选供应商池必须严格按提供商合并展示（`groupCandidatesByProvider`），同商多账号折叠在手风琴内，减少视觉噪音。

---

## 3. GitHub MCP 与 CI 打包注意事项

- **延迟工具加载**：在部分会话中 GitHub MCP 工具属于 deferred tools，必须先通过 `retriever:expand_tools` 展开 `push_files` / `get_file_contents` / `list_commits` 后再调用。
- **批量推送策略**：单次 `push_files` 修改文件较多时（>5 个大文件），建议拆分为 2 批提交，避免单次 payload 过大；确认最后一笔提交后等待 ~10–15 秒，调用 `list_commits` 验证 `github-actions[bot]` 的 `chore(dist): auto-pack ... [skip ci]` 已落地。
- **工作流触发路径**：`.github/workflows/pack-magpie.yml` 监听 `scripts/magpie-dashboard/**`；更新 `docs/`、`memory/`、`logs/` 不会误触无效打包。
