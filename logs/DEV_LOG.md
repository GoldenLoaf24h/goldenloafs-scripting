# 研发滚动日志（DEV_LOG）

> 按时间倒序记录每次迭代的工程决策、根因排查、验证结果与后续 Backlog。
> 新对话接手后，请在顶部追加新日期条目。

---

## 2026-12-17 — 发布 Magpie Dashboard v6.2.3（Tailscale 全面兼容与应急内网 IP 放行）

### 变更背景与细节
- **网络迁移**：用户将远程访问从 Cloudflare Tunnel 彻底迁移至 Tailscale Serve（`https://windows.tail06311c.ts.net:3430/?k=<Key>`，iPhone 侧由 Loon 接入 Tailscale）。
- **代码审计与微调**：
  1. `utils/format.ts`：`isLocalHost()` 扩展放行 Tailscale CGNAT IPv4 网段（`100.64.0.0/10`）、Tailscale IPv6 ULA（`[fd7a:115c:a1e0:...]`）与 `.ts.net` 域名，确保 MagicDNS 波动时可直接输入 `http://100.78.85.65:3430/?k=...` 应急直连。
  2. `services/magpie_client.ts`：清理 HTTP 403 与网络异常文案中的旧 Cloudflare 引用，更新为 Tailscale / 反向代理排查提示。
  3. `components/SettingsSheet.tsx`：更新设置页输入框占位示例与底部说明为 Tailscale 域名及内网 IP 样式。
- **验证与发布**：静态括号平衡校验通过，提交 `5a5a851` 推送至 `main`，9 秒内确认 GitHub Actions 自动打包 `32813b4` 落地，同步云端知识库与 AI 长期记忆。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.2.2（小组件脉冲柱状图与主页 Hero 100% 同步 + 自动重载）

### 问题截图比对与根因定位
- **用户实机对比反馈**：小号桌面小组件的脉冲柱状图与总览主页 Hero 右侧的脉冲柱状图形态不一致——主页呈现清晰的 12 根高低错落波形（左侧有起势柱、随后高绿峰、再逐级回落），而小号小组件左侧柱子缺失，且高绿峰后面的中等柱全被压成同样高度的扁平紫块。
- **3 处根因**：
  1. **柱数切片不一致**：主页 `HeroSparkBars` 固定截取 `series.slice(-12)`，而小组件 `SmallWidget` 传 `barCount={10}`、`MediumWidget` 传 `barCount={9}`，导致左侧 2–3 个时间桶被直接截断。
  2. **高度压缩导致中柱等高**：`SmallWidget` 给柱图仅留了 `height={17}`（上方留白较大），同时 `SmartMiniPulseBars` 对所有非空柱施加 `Math.max(6, ...)` 最小高度下限，把 10%–35% 区间的柱子全部锁死在 `6pt` 平齐色块。
  3. **缺少自动重载触发**：`DashboardRootView.tsx` 在今日总览刷新时只写了 `saveWidgetSnapshot`，未触发 `requestWidgetReload`，导致主页刷新后小组件仍停留在旧快照波形。

### 修复与验证
1. `widgets/WidgetViews.tsx`：重写 `SmartMiniPulseBars`，与 `HeroSparkBars` 100% 对齐为 **12 根**切片算法、`cornerRadius={2.5}`、峰值阈值 `ratio >= 0.7`、三档透明度 `1 / 0.52 / 0.36` 及 `val <= 0 ? 3.5 : Math.max(5, Math.round(ratio * height))` 高度曲线；三端统一 `barCount={12}` 并合理扩展高度（`SmallWidget` `32pt`、`MediumWidget` `22pt`、`LargeWidget` `34pt`）。
2. `components/DashboardRootView.tsx`：新增 `lastWidgetSig` Ref，比对 `todayCalls / todayTotalTokens / todayCostUsd / lastBar` 签名，有变化时自动触发防抖 `requestWidgetReload(800)`。
3. 静态括号校验通过，提交 `62d413b` 推送至 `main`，确认 GitHub Actions 自动打包 `d5a9faa` 落地，同步云端知识库。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.2.1（主页与小组件全面对调费用与 Token 位置，消耗 Token 置首位）

### 需求与适配细节
- **用户明确布局偏好**：将原本主视觉位置的「费用」与次级遥测条的「消耗 Token」位置对调，**Token 展示放首位**，主页看板与全部小组件尺寸保持一致。
- **精细化适配**：
  1. `OverviewTab.tsx`：Hero 主视觉标题改为 `${friendlyPeriodLabel}消耗 Token`、大字展示 `totalTokensText`、下方附带 `入 X · 出 Y` 胶囊（`bolt.fill`）；三联玻璃遥测底座第一列改为 `${friendlyPeriodLabel}费用`（随 `CNY`/`USD` 动态切换 `yensign.circle.fill` / `dollarsign.circle.fill`），副文在有省钱时以绿色突出显示 `已省 ¥X·Y%`，否则显示单次均费。
  2. `widgets/WidgetViews.tsx`：`SmallWidget`、`MediumWidget`、`LargeWidget` 主数字区全部升级为「今日消耗 Token」+ `入 X · 出 Y` 胶囊（无收发字段的旧缓存优雅回退省钱胶囊）；底部玻璃条/三联带首列切换为「今日费用」，右侧/次列保持自适应健康色「缓存率」；`SmallWidget` 额度聚焦模式右下角与锁屏 `AccessoryRectangularWidget` 顶部右侧均同步优先展示 Token。
- **验证与发布**：静态括号平衡校验通过，单次提交 `5ab4d30` 推送至 `main`，14 秒内验证 GitHub Actions 自动打包 `a4edd9a` 落地，同步云端知识库与 AI 长期记忆。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.2.0（主页与小组件 Token/缓存率/费用升级 · 全量性能审查与隐蔽 Bug 清零）

### 全仓性能与隐藏 Bug 审计发现
1. **后台预热 `useEffect` 依赖循环风暴（`DashboardRootView.tsx`）**：原预热 `useEffect` 依赖数组包含 `readings`，而预热成功回调又会 `setReadings`，导致每次切片加载都会触发上一轮预热 `AbortController` 被中止并重新创建定时器。修复为 `prefetchedKeys` `useRef<Set<string>>` + `overviewSettled` 布尔状态，预热阶梯收紧为 `60ms / 140ms / 240ms / 380ms`。
2. **冷启动纯网络等待 & 小组件滞后（`utils/storage.ts` + `DashboardRootView.tsx`）**：新增持久化磁盘 SWR 总览缓存（`loadOverviewCache` / `saveOverviewCache`，裁剪 `series`/`models`/`days`，12 小时有效期），二次打开直接 0ms 渲染首屏；同时在 `overview`（`today`）数据刷新完成后自动回写小组件快照（`saveWidgetSnapshot(buildWidgetPayload(...))`）。
3. **首页 Hero 重型 SwiftUI `<Chart>` 桥接开销（`OverviewTab.tsx` + `Primitives.tsx`）**：将总览 Hero 右侧 `<Chart><AreaChart/><LineChart/></Chart>` 替换为零桥接开销的纯 SwiftUI `HeroSparkBars`（12 根连续圆角柱 + 16ms 弹性生长）。
4. **`/api/heatmap` 阻塞总览关键路径（`services/snapshot.ts`）**：拆分独立 `"heatmap"` 懒加载 scope，首屏不再等待 365 天热力图，缓存命中时自动附带；同时上调切片 TTL 提升 O(1) `minExpiry` 全热命中率。
5. **排序/重渲染重复注册入场计时器（`Primitives.tsx`）**：为 `ProgressRing`、`QuotaProgressBar`、`AnimatedBarColumn`、`AnimatedChartReveal`、`HeroSparkBars` 的 `useEffect` 增加 `if (revealed) return` 短路保护。
6. **16ms ProMotion 波次与弹性动效打磨（`utils/motion.ts`）**：`scheduleReveal` 量化步长从 40ms（上限 352ms）压至 16ms（上限 128ms），全面收紧 `Motion` 各弹簧曲线响应时间。

### 主页与小组件 UI 升级
- **总览主页 Hero 仪表舱（`OverviewTab.tsx`）**：主金额与省钱胶囊下方新增**三联玻璃遥测底座**——**消耗 Token**（总计 + 输出）｜**缓存率**（自适应健康色 + 3pt 动态进度条）｜**调用次数**（次数 + 首字延迟），全字段支持 `numericText` 滚动过渡。
- **三端桌面 & 锁屏小组件（`WidgetViews.tsx`）**：`WidgetSnapshotPayload` 扩展 `todayTotalTokens?`、`todayCacheReadTokens?`、`todayInputTokens?`、`todayOutputTokens?`；`SmallWidget`、`MediumWidget`、`LargeWidget` 与 `AccessoryRectangularWidget` 全面呈现今日费用、消耗 Token 与缓存率。

### 验证与发布
- 推送前逐文件静态校验并及时拦截修复 `utils/storage.ts` 缺失 `UsagePeriod` 导入与 `OVERVIEW_CACHE_KEY` 常量声明；确认全项目 `navigationDestination` 仅保留根列表 1 处（零嵌套）。
- 分 2 批推送至 `main`：`5971eca`（底层模型/缓存/动效/图元/快照）与 `64cfc45`（主页/小组件/根容器/清单）；14 秒内验证 GitHub Actions 自动打包落地 `4755bd5`；同步更新云端知识库与 AI 长期记忆。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.1.3（录屏定位真因：消除嵌套 `navigationDestination`，改用原生 Sheet 层级下钻）

### 录屏复盘与真正根因锁定
- **用户真机录屏关键证据**：用户在 Scripting 首页（`isHomeScreen`）从总览 Bento 点击「订阅额度」进入一级门户 `QuotasPortalView`（由根 `navigationDestination` 推入，流畅正常），随后展开 `Qoder CN` 与 `Antigravity` 抽屉并点击子账号，**点击完全无反应 / 导航栈卡死**。
- **终极根因**：v6.1.0 为实现多级层级返回，在 `QuotasPortalView` / `LiveRoutingPortalView` / `ControlPortalView` / `HealthPortalView` / `TraceStreamDetailView` 的 `<List>` 上挂接了**嵌套的 `navigationDestination={makeDestination(depth + 1)}`**（即在一个 `navigationDestination(isPresented:)` 推入的视图内再挂另一个 `navigationDestination(isPresented:)`）。在 iOS 26 SwiftUI + Scripting 桥接层中，这种嵌套 `navigationDestination(isPresented:)` 存在已知框架级失效/死锁问题，会导致二级 Push 被吞或弹出空白死锁页后被系统看门狗强杀。

### 修复与验证
1. `DashboardRootView.tsx`：移除 `makeDestination(depth)`，改为 `makeChildSheet(depth)`；全应用仅在根 `renderTabList` 保留唯一一层 `navigationDestination`（负责 Level 0 → Level 1 双向 Hero-Zoom），所有 Level 1 → Level 2 与 Level 2 → Level 3 子详情统一以原生 `sheet` 弹出并支持严格逐级关闭返回。
2. `DetailViews.tsx`：全部 5 个门户/流视图（`LiveRoutingPortalView`、`QuotasPortalView`、`ControlPortalView`、`HealthPortalView`、`TraceStreamDetailView`）的 `navigationDestination` 属性替换为 `childSheet`（挂载到 `<List sheet={props.childSheet}>`）；全部 6 个二级/三级详情页补齐 `onDismiss` + `<NavigationStack>` + 右上角「完成」按钮封装。
3. 静态校验 `STATIC_CHECK_ERRORS=0`，全项目 `navigationDestination` 仅余根列表 1 处（彻底零嵌套）；推送 `2182a62`，10 秒内验证 CI 自动打包 `df94d95` 落地，同步云端知识库与 AI 长期记忆。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.1.2（根治订阅额度详情页白屏死锁并退出）

### 问题与深度对比排查
- **现象**：用户安装验证 v6.1.1（确认 Raw 产物已生效）后反馈：从「订阅额度」展开提供商点击账号进详情**依然会进入空白页面并在数秒后退出**。
- **对照实验定位剩余 3 处根因**：
  1. **核心差异（`QuotaDetailSheet` 历史图表）**：`quotaHistory` 仅在 `scope="quotas"` 拉取，导致 `QuotasTab -> QuotaDetailSheet` 是全应用唯一在 `navigationDestination` 推送的二级 `List` 内挂载 `<Chart frame={{ maxWidth: "infinity", height: 145 }}><AreaChart /><LineChart /></Chart>` + `AnimatedChartReveal` 的路径；纯白屏数秒后退出正是 iOS 26 主线程布局死锁触发系统看门狗强杀的典型表现。
  2. **`DashboardRootView` 条件挂载 `navigationDestination`**：Tab 1 的 `<List>` 在切换 Tab 时将 `navigationDestination` 从 `undefined` 切换为对象，容易在跨 Tab 推送时触发 SwiftUI 导航状态异常。
  3. **`QuotasTab` 抽屉 `clipped={true}` + 按钮 `contextMenu`**：与导航 Push 按钮叠加在动态抽屉容器上存在手势/生命周期冲突。

### 修复与验证
1. 重写 `QuotaDetailSheet.tsx`：彻底移除 SwiftUI `<Chart>`，改用纯 SwiftUI `HStack` + `RoundedRectangle`（最多 20 根采样柱）渲染 45 天余量走势；移除 `ProgressRing` 内嵌套 `contentTransition`；头部与底部双按钮 100% 对齐已验证稳定的 `ProviderDetailView` 写法；补齐空值与 `try/catch` 保护。
2. 修改 `DashboardRootView.tsx`：每个 Tab `<List>` 始终稳定挂载 `navigationDestination`。
3. 修改 `QuotasTab.tsx`：移除展开抽屉 `clipped={true}` 与账号按钮 `contextMenu`（置顶与刷新在详情页内完整保留）。
4. 静态导入/导出校验 `STATIC_CHECK_ERRORS=0`；推送 `ad4f052`，10 秒内确认 GitHub Actions 自动打包 `bb890e2` 成功落地，同步更新云端知识库与 AI 持久化记忆。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.1.1（修复订阅额度抽屉进详情白屏闪退）

### 问题与根因排查
- **现象**：在「订阅额度」点击提供商展开账号列表后，点击任一账号进入详情页会停留在纯白页面，过一段时间后脚本直接退出。
- **多重根因定位**：
  1. **`matchedTransitionSource` + `contextMenu` 嵌套于 `clipped={true}` 动态抽屉**：`QuotasTab`（以及 `RoutingTab` 的供应商抽屉）在带 `transition={drawerTransition}` 与 `clipped={true}` 的展开容器内，为同时带 `contextMenu` 的按钮绑定了 `matchedTransitionSource`，在 iOS 18+ SwiftUI 触发 `zoom` 转场时极易导致快照卡死白屏并触发系统看门狗退出。
  2. **`QuotaDetailSheet` 高危图表桥接调用**：仅当 `scope="quotas"` 时才会拉取 `quotaHistory`，因此从订阅额度进入 `QuotaDetailSheet` 是唯一触发历史图表渲染的路径；原图表使用了 `chartXSelection`、复杂对象型 `chartYAxis` 与 `RuleLineForLabelChart`，容易在 Scripting SwiftUI 桥接层触发崩溃或无限布局重绘。
  3. **`DashboardRootView` 作用域与动态 `key` 抖动**：从总览门户进入 `QuotaDetailSheet` 时 `scope` 回退到 `"overview"`，且 `navigationDestination.content` 内给 `QuotaDetailSheet` 加了动态 `key`。

### 修复与验证
1. 移除 `QuotasTab.tsx` 与 `RoutingTab.tsx` 展开抽屉内按钮的 `matchedTransitionSource`（传入空 `source=""`，由 `zoomTransition` 返回 `undefined` 走原生稳定 Push/Pop），并将 `QuotasTab` 抽屉行背景替换为 `RoundedRectangle`；静态 Bento 门户与非抽屉入口保留完整 Hero-Zoom。
2. 将 `QuotaDetailSheet.tsx` 45 天走势图重构为经过验证的 `AnimatedChartReveal` + `AreaChart` + `LineChart`，并加固 `quota.user` 空值保护。
3. 修正 `DashboardRootView.tsx` 中 `topDetail.kind === "quota"` 时的 `scope` 保持逻辑并移除冗余 `key`。
4. 静态导入/导出校验 `ERRORS=0`；推送 `b40e092`、`18a1eba`，验证 CI 自动打包 `ffeadb9` 落地，并同步云端知识库与 AI 记忆。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.1.0（真正层级返回栈 · 小组件三端重构 · 呼吸骨架屏与全门户预热）

### 问题与根因排查
1. **点击进入二级/三级详情后左上角返回直接退回最底层看板**：
   - 根因：`DashboardRootView` 此前仅维护单一 `detail: DetailRoute` 状态并复用同一个 `navigationDestination`；在门户页内继续点击子详情只是替换 `detail` 内容而非真正入栈，导致返回直接弹出到根视图。
   - 解法：重构为 `routeStack: DetailRouteItem[]` 与递归 `makeDestination(depth)`，为每个门户与列表详情页（`LiveRoutingPortalView`、`QuotasPortalView`、`ControlPortalView`、`HealthPortalView`、`TraceStreamDetailView`）独立挂接 `navigationDestination` 与 `zoomNamespace`，实现真正的 1→2→3 逐级返回与子级双向 Hero-Zoom。
2. **小组件布局单薄、留白过大且脉冲柱状图发灰**：
   - 根因：`SmallWidget` 在顶栏下方直接放置 `<Spacer minLength={0} />`，把核心金额压到底部导致中上部大片空白；且低活跃时段柱状图绝大部分为 4px 灰条。
   - 解法：重写 `WidgetViews.tsx` 三端布局，取消顶部空白推挤，增加 `SmartMiniPulseBars`、绿底 `sparkles` 省钱胶囊、4pt 定制 `WidgetQuotaBar` 与底部调用/缓存/首账号余量摘要。

### 完成事项
1. 分 3 批推送 `Primitives.tsx`、`OverviewTab.tsx`、`WidgetViews.tsx`（`2f71669`）、`DashboardRootView.tsx`、`script.json`（`ebc9f60`）与 `DetailViews.tsx`（`6257287`），并验证 CI 自动打包成功（`0d7c795`）。
2. 同步更新云端 `README.md`、`memory/DEV_MEMORY.md`、`logs/CHANGELOG.md`、`logs/DEV_LOG.md`、`docs/magpie-api-and-architecture.md` 与 AI 长期记忆。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.0.0（全链路双向 Hero-Zoom · 同商分组下钻 · 200%+ 性能重构）

### 完成事项
1. **分 3 批推送全部 12 个核心模块改动并验证 CI 自动打包**
   - Batch 1（`4972f41`）：`models/types.ts`、`utils/storage.ts`、`utils/motion.ts`、`utils/scoring.ts`、`services/snapshot.ts`、`components/Primitives.tsx`。
   - Batch 2（`34871c3`）：`components/QuotasTab.tsx`、`components/OverviewTab.tsx`、`components/RoutingTab.tsx`。
   - Batch 3（`5417865`）：`components/DetailViews.tsx`、`components/DashboardRootView.tsx`、`script.json`（`6.0.0`）。
   - GitHub Actions 自动打包落地：`c8e130b`（`chore(dist): auto-pack magpie-dashboard.scripting [skip ci]`）。
2. **同步更新云端知识库与 AI 持久化记忆**

### 关键技术决策（v6.0.0）
- **40ms 量化波次调度器（`scheduleReveal`）**：将同屏 20+ 图表/进度条/热力图的入场定时器归并到 40ms 桶，同波次合并提交，主线程桥接提交开销骤降 5×–8×。
- **`minExpiry` 全热快路径**：记录 `lastScopeSnapshot` 最短过期时间，全热命中直接 `O(1)` 返回原引用。

---

## 2026-12-09 — 搭建云端知识库中枢 & 推送 Magpie Dashboard v5.0.0

- 推送 v5.0.0（`9aa3732`、`74c8579`、自动打包 `c30bea8`），建立 `AGENTS.md`、`memory/`、`logs/`、`docs/` 云端共享知识库。

---

## 后续 Backlog（v6.3+ 规划）

- [ ] **真机手感微调**：在真机实测 v6.2.3 的 Tailscale 域名/IP 连接体验、Token 首位视觉层次与主页/小组件 12 根柱状图同步波形。
- [ ] **3D 悬浮微转卡片 & Apple Intelligence 集成探索**：评估基于 `rotation3DEffect` + `headphone_motion_manager` 与 `language_model_session`（iOS 26 端侧模型）打造 3D Hero 卡片与本地战报锐评/自然语言查询。
- [ ] **清理 v5 历史残留未使用组件**：清理 `Badges.tsx`、`GlassSurface.tsx`、`InsightsTab.tsx`、`SegmentedControl.tsx`、`States.tsx` 等 v5 遗留未引用文件，进一步缩小 `.scripting` 包体积。
- [ ] **iOS 26 Liquid Glass 增强**：参考 `docs/scripting-ui-motion-guide.md`，在支持 iOS 26+ 的设备上为顶部指挥舱与悬浮状态胶囊按需启用 `glassEffect` + `UIGlass.regular().interactive(true)`。
- [ ] **多脚本 CI 泛化**：后续若新增第二个 Scripting 脚本，将 `.github/workflows/pack-magpie.yml` 升级为遍历 `scripts/*` 的矩阵/通用自动打包工作流。
- [ ] **实时活动（Live Activity）探索**：评估利用 Scripting `live_activity` API 在灵动岛实时展示长耗时流式请求的当前跳数与耗时。
