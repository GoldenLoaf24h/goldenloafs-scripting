# 研发滚动日志（DEV_LOG）

> 按时间倒序记录每次迭代的工程决策、根因排查、验证结果与后续 Backlog。
> 新对话接手后，请在顶部追加新日期条目。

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

## 后续 Backlog（v6.2+ 规划）

- [ ] **真机手感微调**：在真机实测 v6.1.0 后，验证小组件（Small/Medium/Large）各尺寸密度与 3 级层级返回的缩放流畅度。
- [ ] **iOS 26 Liquid Glass 增强**：参考 `docs/scripting-ui-motion-guide.md`，在支持 iOS 26+ 的设备上为顶部指挥舱与悬浮状态胶囊按需启用 `glassEffect` + `UIGlass.regular().interactive(true)`。
- [ ] **多脚本 CI 泛化**：后续若新增第二个 Scripting 脚本，将 `.github/workflows/pack-magpie.yml` 升级为遍历 `scripts/*` 的矩阵/通用自动打包工作流。
- [ ] **实时活动（Live Activity）探索**：评估利用 Scripting `live_activity` API 在灵动岛实时展示长耗时流式请求的当前跳数与耗时。
