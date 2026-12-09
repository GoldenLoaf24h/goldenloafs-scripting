# AGENTS.md — 云端脚本开发与新对话接手协议

本仓库 (`GoldenLoaf24h/goldenloafs-scripting`) 是 **iOS Scripting 应用脚本的云端共享知识库与长期开发目录**。任何新对话或开发者在修改代码、排查问题或新增脚本前，请严格按本协议接手并保持云端记忆与日志同步。

---

## 1. 新对话 3 步快速接手（Mandatory Onboarding）

1. **先读记忆**：读取 [`memory/DEV_MEMORY.md`](memory/DEV_MEMORY.md) 了解开发环境、Scripting SwiftUI 已知坑点、动效红线与交付规范。若任务涉及 Magpie 路由看板，同时读取 [`memory/MAGPIE_ROUTING_CONTEXT.md`](memory/MAGPIE_ROUTING_CONTEXT.md)。
2. **再看日志**：读取 [`logs/DEV_LOG.md`](logs/DEV_LOG.md) 与 [`logs/CHANGELOG.md`](logs/CHANGELOG.md)，确认当前最新版本、近期决策、已修 Bug 与未完成 Backlog。
3. **查文档边界**：写 Scripting 代码前，先查 [`docs/scripting-api-catalog.md`](docs/scripting-api-catalog.md) 与 [`docs/scripting-ui-motion-guide.md`](docs/scripting-ui-motion-guide.md)，禁止凭空臆造不存在的 Scripting API。

---

## 2. 双向同步铁律（每次实质迭代必须执行）

完成任意功能迭代、架构重构或 Bug 修复后，除推送 `scripts/<name>/` 源码外，**必须同步更新**：

- **`logs/DEV_LOG.md`**：追加当日条目，记录「改动目标 → 根因/方案 → 改动文件 → 遗留/下一步」。
- **`logs/CHANGELOG.md`**：若 `script.json` 版本号递增，补充对应版本变更摘要与提交 SHA。
- **`memory/DEV_MEMORY.md`**：若踩到新的 Scripting 运行时/UI 坑点、确认了新的架构约定或用户偏好，立刻沉淀为可复用规则（只写验证过的结论，不堆流水账）。
- **AI 长期记忆**：若具备记忆工具，同步更新对应持久记忆，保持云端仓库与本地记忆一致。

---

## 3. 脚本开发与发布流程

### 3.1 目录规范
- 每个独立脚本放在 `scripts/<script-slug>/` 下，根目录必须包含 `script.json` 与 `index.tsx`。
- 编译/打包产物由 GitHub Actions 自动输出至 `dist/<script-slug>.scripting`，**禁止手动修改 `dist/`**。

### 3.2 推送与打包交付规范
1. 修改脚本源码并递增 `scripts/<script-slug>/script.json` 中的 `version`。
2. 提交前进行静态导入/导出与类型符号检查，确保零断链、零未定义标识符。
3. 推送至 `main` 分支后，等待 `.github/workflows/pack-magpie.yml`（或对应工作流）自动生成 `chore(dist): auto-pack ... [skip ci]` 提交。
4. 向用户交付 Raw 导入链接时，**必须使用 `text` 代码块包裹纯文本 URL**（避免富文本渲染或搜索跳转污染链接）：

```text
https://raw.githubusercontent.com/GoldenLoaf24h/goldenloafs-scripting/main/dist/magpie-dashboard.scripting
```

---

## 4. 协作与代码风格红线

- **语言**：与用户沟通一律使用**简体中文**，直奔结论、避免无依据夸赞与客套。
- **性能优先**：iOS Scripting 运行在 JS 桥接 + SwiftUI 渲染层，严禁在列表单元格内堆叠多个独立 `setInterval`、严禁在无数据变化时触发整树 React 重绘。
- **动效质感**：所有页面转场优先使用双向 Hero-Zoom（`matchedTransitionSource` + `navigationTransition`），可展开面板必须脱离 `List` 单行高度跳变，图表/进度条/圆环首屏必须具备从无到有的弹性生长动效。
- **不破坏现有功能**：任何重构或性能优化不得移除既有业务能力（网关暂停/恢复、冷却解除、Agent 切模、Provider 测活、额度置顶/批量刷新、桌面小组件、演示模式）。
