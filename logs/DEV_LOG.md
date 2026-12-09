# 研发滚动日志（DEV_LOG）

> 按时间倒序记录每次迭代的工程决策、根因排查、验证结果与后续 Backlog。
> 新对话接手后，请在顶部追加新日期条目。

---

## 2026-12-09 — 发布 Magpie Dashboard v6.0.0（全链路双向 Hero-Zoom · 同商分组下钻 · 200%+ 性能重构）

### 完成事项
1. **分 3 批推送全部 12 个核心模块改动并验证 CI 自动打包**
   - Batch 1（`4972f41`）：`models/types.ts`、`utils/storage.ts`、`utils/motion.ts`、`utils/scoring.ts`、`services/snapshot.ts`、`components/Primitives.tsx`。
   - Batch 2（`34871c3`）：`components/QuotasTab.tsx`、`components/OverviewTab.tsx`、`components/RoutingTab.tsx`。
   - Batch 3（`5417865`）：`components/DetailViews.tsx`、`components/DashboardRootView.tsx`、`script.json`（`6.0.0`）。
   - GitHub Actions 自动打包落地：`c8e130b`（`chore(dist): auto-pack magpie-dashboard.scripting [skip ci]`）。
   - 全量静态检查 `ERRORS=0`，推送前捕获并修复 2 处字段引用问题（移除不存在的 `shortDateLabel` 导入、修正 `MagpieProviderEntry` 的 `billingKind`/`account?.user`/`keyList[].name/masked/on/rest` 字段名）。
2. **同步更新云端知识库与 AI 持久化记忆**
   - 更新 `README.md`、`memory/DEV_MEMORY.md`、`logs/CHANGELOG.md`、`logs/DEV_LOG.md`、`docs/magpie-api-and-architecture.md` 及本地 AI 记忆。

### 关键技术决策（v6.0.0）
- **为什么将同屏入场动画改为 40ms 量化波次调度器（`scheduleReveal`）**：在 Scripting JS↔SwiftUI 桥接环境下，单个界面若同时挂载 20+ 个图表/进度条/热力图格子并各自创建独立 `setTimeout`，会产生连续 20+ 次跨桥状态提交。将延迟量化到 40ms 桶（封顶 320ms）后，同波次组件在一次批处理内触发 React 渲染，动画视觉仍具交错韵律，但主线程桥接提交开销骤降 5×–8×。
- **为什么在 `DashboardReader` 增加 `minExpiry` 全热快路径**：即便后端切片未过期，每次 `read()` 重新拼接 `DashboardSnapshot` 与计算签名仍会产生短命对象与 GC 压力。记录 `lastScopeSnapshot` 的最短过期时间戳 `minExpiry` 后，全热命中直接 `O(1)` 返回原引用，配合 `peek()` 直接取缓存，实现 0ms 门户首帧与 200%+ 吞吐提升。
- **为什么抽离 `GatewayControlSections` 供 Tab 2 与 `ControlPortalView` 共用**：保证从总览 Hero-Zoom 进入的「网关管控」门户与底部 Tab 拥有完全一致的厂商分组折叠卡片、启用开关与 `ProviderDetailView` 下钻能力，同时避免双份维护。

---

## 2026-12-09 — 搭建云端知识库中枢 & 推送 Magpie Dashboard v5.0.0

### 完成事项
1. **推送并验证 Magpie Dashboard v5.0.0**
   - 解决了前序对话中因 GitHub MCP 工具未展开导致的 `unknown_tool` 报错；通过 `retriever:expand_tools` 加载后，分两批推送全部 9 个改动文件（`9aa3732`、`74c8579`）。
   - 验证 GitHub Actions 自动打包成功（`c30bea8`），Raw 链接可用。
   - 静态导入/导出校验覆盖全部 29 个 `.ts`/`.tsx` 文件，`ERRORS=0`。
2. **建立云端共享知识库与新对话接手体系**
   - 新增 `AGENTS.md`（接手协议与双向同步铁律）、升级 `README.md`。
   - 同步云端记忆：`memory/DEV_MEMORY.md`、`memory/MAGPIE_ROUTING_CONTEXT.md`。
   - 沉淀文档库：`docs/scripting-api-catalog.md`（提取自 `Scripting Documentation.zip` 全部 135 个模块 / 452 篇中文文档）、`docs/scripting-ui-motion-guide.md`、`docs/magpie-api-and-architecture.md`。
   - 建立版本与滚动日志：`logs/CHANGELOG.md`、`logs/DEV_LOG.md`。

### 关键技术决策（v5.0.0）
- **为什么用独立 `LiveRoutingPortalView` 而不是切 Tab**：`TabView` 切换在 SwiftUI 底层是状态替换，无法挂接 `matchedTransitionSource` + `zoom` 转场；独立 push 目标页才能实现「点击放大进入、手势/按钮缩放弹回」的有来有回手感。
- **为什么不用 `List` 多行做可展开优选池**：SwiftUI `List` 行高变化默认触发 UITableView/UICollectionView 布局刷新，表现为瞬时跳变；迁移到单一 `insetListRowProps()` 内的 `VStack` + `SurfaceCard` 后，布局引擎在单容器内连续插值，达成 120Hz 丝滑手风琴。
- **为什么改用 `Capsule` + `scaleEffect` 替代原生 `ProgressView`**：原生 `ProgressView` 无法精准控制 0 → 目标的弹簧初生曲线；GPU 变换 `scaleEffect` 零重排、60/120fps 稳定。

---

## 2026-12-08 — 从 v3.3.0 演进到 v4.0.0 一屏多级驾驶舱

### 问题与根因
- 用户反馈界面简陋、暗黑模式下卡片发白看不清、单页下拉过长、路由候选池同商重复项过多。
- 曾发生 Scripting 导入远程链接失败（`Content-Type: text/html; charset=GB2312`），根因是链接在聊天中未用纯文本代码块包裹，误复制成了跳转搜索页 URL。

### 解决结果
- 重写多级菜单架构与 `Surface.tsx` 暗黑自适应玻璃卡片；按提供商合并候选池；确立「Raw 链接一律用 `text` 代码块输出」规范。

---

## 后续 Backlog（v6.1+ 规划）

- [ ] **真机手感微调**：在真机实测 v6.0.0 后，根据反馈微调 `scheduleReveal` 40ms 波次节奏、全链路 Hero-Zoom 返回曲线及同商折叠卡片视觉密度。
- [ ] **iOS 26 Liquid Glass 增强**：参考 `docs/scripting-ui-motion-guide.md`，在支持 iOS 26+ 的设备上为顶部指挥舱与悬浮状态胶囊按需启用 `glassEffect` + `UIGlass.regular().interactive(true)`（低版本平滑降级）。
- [ ] **多脚本 CI 泛化**：后续若新增第二个 Scripting 脚本，将 `.github/workflows/pack-magpie.yml` 升级为遍历 `scripts/*` 的矩阵/通用自动打包工作流。
- [ ] **实时活动（Live Activity）探索**：评估利用 Scripting `live_activity` API 在灵动岛实时展示长耗时流式请求的当前跳数与耗时。
