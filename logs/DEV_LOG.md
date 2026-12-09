# 研发滚动日志（DEV_LOG）

> 按时间倒序记录每次迭代的工程决策、根因排查、验证结果与后续 Backlog。
> 新对话接手后，请在顶部追加新日期条目。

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

## 后续 Backlog（v5.1+ 规划）

- [ ] **真机手感微调**：在真机实测 v5.0.0 后，根据反馈微调 `LiveRouteTopologyFlow` 粒子速度、`Hero-Zoom` 返回曲线及 `CandidateProviderPoolSection` 卡片间距。
- [ ] **iOS 26 Liquid Glass 增强**：参考 `docs/scripting-ui-motion-guide.md`，在支持 iOS 26+ 的设备上为顶部指挥舱与悬浮状态胶囊按需启用 `glassEffect` + `UIGlass.regular().interactive(true)`（低版本平滑降级）。
- [ ] **多脚本 CI 泛化**：后续若新增第二个 Scripting 脚本，将 `.github/workflows/pack-magpie.yml` 升级为遍历 `scripts/*` 的矩阵/通用自动打包工作流。
- [ ] **实时活动（Live Activity）探索**：评估利用 Scripting `live_activity` API 在灵动岛实时展示长耗时流式请求的当前跳数与耗时。
