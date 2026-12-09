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
- **验证解法**：将整组可展开卡片放入**单个 `insetListRowProps()` 包裹的 `VStack`** 内，每个卡片使用 `SurfaceCard`，并在容器 `VStack` 上绑定 `animation={{ animation: Motion.disclosure(), value: expandedKey }}`，抽屉内容加 `transition={Motion.drawerTransition()}`，箭头用 `rotationEffect={open ? 180 : 0}`。该模式已统一落地于候选优选池（`CandidateProviderPoolSection`）、订阅额度同商分组（`QuotasTab`）与网关供应商同商分组（`GatewayControlSections`），实现 120Hz 弹簧展开/收起。

### 2.2 展开抽屉内禁止混用 `matchedTransitionSource` + `contextMenu` 与高危图表 API（v6.1.1 重大踩坑）
- **现象**：在 `QuotasTab` 展开提供商抽屉后点击子账号进入 `QuotaDetailSheet`，会卡在纯白页面并在数秒后直接退出/崩溃。
- **验证根因**：
  1. **SwiftUI Zoom 快照死锁**：在带有 `transition={drawerTransition}` + `clipped={true}` 的展开抽屉内，若按钮同时挂载 `matchedTransitionSource` 与 `contextMenu`，触发 `zoom` 转场时 SwiftUI 快照/过渡极易白屏卡死并触发看门狗退出。
  2. **高危 Chart 桥接属性**：`QuotaDetailSheet` 此前在存在历史采样（仅 `scope="quotas"` 会拉取 `quotaHistory`）时渲染了 `chartXSelection` + 复杂对象型 `chartYAxis` + `RuleLineForLabelChart`，在 Scripting SwiftUI Charts 桥接层易引发异常或无限重排。
- **红线规范**：
  - 凡是位于动态抽屉内的子项按钮，**禁止挂接 `matchedTransitionSource`**；`zoomTransition(source)` 须在 `!source` 时返回 `undefined`，让抽屉子项走原生无风险 SwiftUI Push/Pop（外层静态 Bento 门户卡片与非抽屉卡片继续享受双向 Hero-Zoom）。
  - `<Chart>` 禁用 `chartXSelection` 与 `RuleLineForLabelChart`。
  - `DashboardRootView` 在 `topDetail.kind === "quota"` 且来自额度 Tab 或 `quotasPortal` 时保持 `scope = "quotas"`，避免跳转中途切回 `"overview"` 触发重渲染；`navigationDestination.content` 内不对 `QuotaDetailSheet` 挂动态 `key`。

### 2.3 全链路双向 Hero-Zoom 与真正的多级层级返回
- **单槽位跳转陷阱（v6.0.0 曾出现）**：若根视图只维护单个 `detail: DetailRoute` 状态并复用同一个 `navigationDestination`，在门户页内继续点击子详情会直接覆盖 `detail`，导致点击左上角返回时**直接退回最底层看板**，无法逐级返回。
- **验证解法（v6.1.0）**：在 `DashboardRootView` 维护最多 3 层的 `routeStack: DetailRouteItem[]` 与 `makeDestination(depth)`，并将 `navigationDestination={makeDestination(depth + 1)}` 与 `zoomNamespace` 逐级透传给 `LiveRoutingPortalView`、`QuotasPortalView`、`ControlPortalView`、`HealthPortalView` 及 `TraceStreamDetailView` 的 `<List>`。点击返回或右滑返回仅弹出栈顶一层（`prev.slice(0, depth)`），同时保留每一级的双向 Hero-Zoom 过渡；切换底部 Tab 时自动 `setRouteStack([])` 清栈。

### 2.4 图表 / 圆环 / 进度条「从无到有」入场生长与波次调度
- **踩坑**：原生 `ProgressView` 不支持自定义弹性生长曲线；部分 Scripting 版本 `Animation` 链式 `.delay()` 兼容性不一致；首屏 20+ 个图表/条形图各自开独立 `setTimeout` 会引发频繁 React 提交风暴。
- **验证解法**：
  - 进度条用 GPU 合成的双层 `Capsule`（`scaleEffect={{ x: displayed, y: 1, anchor: "leading" }}`），垂直柱状图用 `RoundedRectangle` + `scaleEffect={{ x: 1, y: displayed, anchor: "bottom" }}`，原生 `Chart` 用 `AnimatedChartReveal` 包裹，Token 光谱用 `AnimatedSpectrumBar`，28 天热力图用 `ActivityHeatmapGrid`。
  - **40ms 量化波次调度器（`scheduleReveal`）**：`utils/motion.ts` 将所有入场延迟统一量化到 40ms 波次桶（`32 + round(delayMs/40)*40`，封顶 320ms），同波次所有组件共享单个 timer 合并提交，将首屏定时器与桥接提交次数压缩 5×–8×。
  - **冷启动骨架屏（`DashboardSkeletonView`）**：禁止冷启动时仅放一个裸 `<ProgressView />`，改用带 `Motion.energyPulse()` 呼吸透明度的玻璃骨架占位。

### 2.5 性能优化与功耗控制红线（v6.0.0+ 达成 200%+ 性能跃升）
- **O(1) 零分配全热缓存快路径**：`DashboardReader.read()` 在 `lastScopeSnapshot` 上维护 `minExpiry`；当所有切片均未过期时直接返回缓存对象引用，零对象分配、零签名重算；`peek()` 直接 `O(1)` 命中 `lastScopeSnapshot.get(scopeKey)`。
- **交错后台预热**：总览加载稳定后，在 `220ms` / `480ms` / `740ms` 依次后台预热 `trace`、`control`、`health` 缓存（命中 `minExpiry` 时零开销），使全部 4 个 Bento 门户点击均实现 0ms 直出。
- **合并定时器**：禁止同屏多子组件各自开 `setInterval`。`LiveRouteTopologyFlow` 单时钟 3 相位脉冲，**空闲时彻底停表（零唤醒）**。
- **结构签名短路**：轮询计算各接口轻量签名（如 `traceSignature`），数据无实质变化时直接返回**完全相同的 `DashboardSnapshot` 对象引用（`===`）**，零重绘。
- **并发请求去重与分级 TTL**：`inflight` Map 合并重复请求；`trace` 轮询期间重型元数据（`state`/`providers` 90s、`groups` 180s）长缓存，2s 轮询只打轻量 `/api/trace`；无流式请求自动降频至 3.5s。
- **副作用隔离**：`setReducedMotion`、`setIconRemoteConnection` 必须放在 `useEffect` 内，禁止写在组件渲染体中。

### 2.6 桌面小组件布局规范（WidgetViews）
- 小组件顶部禁止在顶栏下方直接放无约束 `<Spacer />` 把核心内容压到底部，导致中上部大片空白（v6.0.0 `SmallWidget` 曾出现）。
- `SmallWidget` 采用「顶栏并发状态 + 中上实花与 `sparkles` 省钱胶囊 + `SmartMiniPulseBars` 脉冲柱 + 底部调用/缓存/首账号余量」四段紧凑布局；`MediumWidget` 与 `LargeWidget` 统一使用 4pt 定制 `WidgetQuotaBar` 替代厚重默认 `ProgressView`。

### 2.7 深浅色适配、视觉层次与数据字段核对
- 严禁在暗黑模式下硬编码亮色背景卡片，所有表面统一使用系统语义色与 `Surface.tsx` 封装组件。
- 总览页「账号额度雷达」默认按**充足优先**（`abundant`）排序，提供内联二级 `Menu` 支持 `充足优先 / 告急优先 / 置顶优先 / 名称排序` 实时切换并持久化到 `MagpieSettings.quotaSortMode`。
- `MagpieProviderEntry` 的计费字段为 `billingKind` / `billing`，账号用户名为 `account?.user`，Key 列表元素字段为 `keyList[].name` / `masked` / `on` / `rest`。

### 2.8 `navigationDestination` 详情页内禁用 SwiftUI `<Chart>` 与 Tab 条件挂载（v6.1.2 深度排查实证）
- **现象**：v6.1.1 移除抽屉 `matchedTransitionSource` 与 `RuleLineForLabelChart` 后，从 `QuotasTab` 展开抽屉点账号进 `QuotaDetailSheet` 仍然白屏并在数秒后退出；而同一时间从 `OverviewTab` 进 `QuotaDetailSheet`（无 `quotaHistory`）或从 `RoutingTab` 进 `ProviderDetailView`（无 `<Chart>`）均正常。
- **验证根因**：
  1. **`<Chart>` 在 `navigationDestination` Push 详情页内布局死锁**：只有 `scope="quotas"` 会拉取 `quotaHistory`，使 `QuotasTab -> QuotaDetailSheet` 成为唯一在二级 `List` 详情页内渲染 `<Chart frame={{ maxWidth: "infinity", height: 145 }}><AreaChart /><LineChart /></Chart>`（且外包 `AnimatedChartReveal`）的路径；在 iOS 26 + Scripting 桥接层中极易触发主线程布局死锁并被看门狗强杀。
  2. **Tab `<List>` 条件挂载 `navigationDestination` 抖动**：此前仅对当前 `activeTab` 传入 `navigationDestination`、其他 Tab 传 `undefined`，切换 Tab 时 SwiftUI 视图树反复销毁/重建导航目标绑定。
  3. **抽屉按钮上的 `clipped={true}` + `contextMenu` 干扰**：在动态展开抽屉内给触发 Push 的按钮套 `contextMenu` 与父容器 `clipped={true}`，叠加 iOS 26 触控/菜单手势容易干扰导航 Push 生命周期。
- **铁律**：
  - `navigationDestination` 推送的二级/三级 `List` 详情页中，趋势图优先使用**纯 SwiftUI 轻量 `HStack` + `RoundedRectangle` 柱条**（最多 20 根），避免在 Push 详情页 `List` 内挂载 `<Chart><AreaChart>/<LineChart>`。
  - 每个 `Tab` 的根 `<List>` 必须**始终稳定传入 `navigationDestination` 对象**，仅通过 `isPresented: activeTab === tabId && routeStack.length > 0` 控制显隐，禁止传 `undefined` 切换。
  - 展开抽屉内的导航按钮保持纯净（不挂 `matchedTransitionSource`、不挂 `contextMenu`，抽屉容器不加 `clipped={true}`）；置顶/刷新等次级操作统一放进详情页内。

---

## 3. GitHub MCP 与 CI 打包注意事项

- **延迟工具加载**：在部分会话中 GitHub MCP 工具属于 deferred tools，必须先通过 `retriever:expand_tools` 展开 `push_files` / `get_file_contents` / `list_commits` 后再调用。
- **避免分支 push 冲突与验证打包**：推送 `scripts/magpie-dashboard/**` 触发 `pack-magpie.yml` 后，等待 ~12–15 秒并调用 `list_commits` 确认 `chore(dist): auto-pack ... [skip ci]` 已落地，再推送 `docs/`、`memory/`、`logs/`，防止与 `github-actions[bot]` 发生 non-fast-forward 冲突；若偶发 GitHub webhook 未触发，微调 `script.json` 再次推送即可触发打包。
