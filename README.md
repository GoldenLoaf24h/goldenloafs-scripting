# GoldenLoaf's Scripting Hub

> **iOS Scripting 脚本长期开发仓库 · 云端共享知识库 · 自动打包发布中心**

本仓库用于集中管理自研 iOS [Scripting](https://scripting.fun) 脚本源码、官方 API 速查文档、跨对话持久化开发记忆与迭代日志。任何新对话或设备均可直接读取 [`AGENTS.md`](AGENTS.md) 无缝接手开发。

---

## 快速导入（Scripting 远程 Raw 链接）

在 iOS **Scripting** App →「导入远程脚本」中粘贴以下纯文本链接即可安装或更新：

### Magpie Dashboard（当前版本 `v6.2.3`）

```text
https://raw.githubusercontent.com/GoldenLoaf24h/goldenloafs-scripting/main/dist/magpie-dashboard.scripting
```

---

## 云端知识库与协作中枢

| 目录 / 文件 | 用途 | 新对话是否必读 |
| --- | --- | --- |
| [`AGENTS.md`](AGENTS.md) | 新对话 AI 接手协议、同步铁律、开发与发布规范 | **必读** |
| [`memory/DEV_MEMORY.md`](memory/DEV_MEMORY.md) | 核心开发记忆：环境偏好、Scripting 坑点、UI/动效红线、发布规范 | **必读** |
| [`memory/MAGPIE_ROUTING_CONTEXT.md`](memory/MAGPIE_ROUTING_CONTEXT.md) | Magpie `Auto` 路由组（13 成员 / 8 池 / 12 意图）业务上下文 | 涉及 Magpie 时必读 |
| [`logs/DEV_LOG.md`](logs/DEV_LOG.md) | 滚动开发日志、根因分析、已修 Bug 与 v6.3+ Backlog | **必读** |
| [`logs/CHANGELOG.md`](logs/CHANGELOG.md) | 各版本演进记录与提交索引 | 按需查阅 |
| [`docs/scripting-api-catalog.md`](docs/scripting-api-catalog.md) | 官方 Scripting 135 个模块 / 452 篇中文文档全量索引 | 开发前查边界 |
| [`docs/scripting-ui-motion-guide.md`](docs/scripting-ui-motion-guide.md) | UI、动画曲线、Hero-Zoom、Liquid Glass、图表与性能实战手册 | 写界面/动效必查 |
| [`docs/magpie-api-and-architecture.md`](docs/magpie-api-and-architecture.md) | Magpie Dashboard 架构、远程 API 契约、SWR 缓存与算法评分文档 | 改 Magpie 必查 |

---

## 仓库目录结构

```text
goldenloafs-scripting/
├── AGENTS.md                        # 新对话接手协议与同步规范
├── README.md                        # 仓库总览与 Raw 链接入口
├── .github/workflows/
│   └── pack-magpie.yml              # 监听 scripts/magpie-dashboard/** 自动打包 .scripting
├── docs/                            # 云端技术文档与 Scripting 官方 API 提炼库
├── memory/                          # 持久化开发记忆（与 AI 长期记忆双向同步）
├── logs/                            # 版本变更日志与滚动研发日志
├── scripts/
│   └── magpie-dashboard/            # Magpie Dashboard 源码（v6.2.3，29 个 TS/TSX + 63 个图标）
├── dist/
│   └── magpie-dashboard.scripting   # CI 自动构建产物（勿手动编辑）
└── tools/
    └── pack.ps1                     # Windows PowerShell 本地打包脚本
```

---

## 脚本清单

| 脚本 | 路径 | 当前版本 | 说明 |
| --- | --- | --- | --- |
| **Magpie Dashboard** | `scripts/magpie-dashboard/` | `6.2.3` | Magpie 远程监控与管控看板：原生兼容 Tailscale 域名（`*.ts.net`）与 `100.64.0.0/10` 内网直连；主页 Hero 与三端/锁屏小组件采用「消耗 Token 首位 + 费用/缓存率玻璃遥测条」视觉层次，12 根脉冲柱状图 100% 同步；内置 0ms 磁盘 SWR 冷启动秒开、16ms ProMotion 波次调度与单层根 Push + 原生 Sheet 零死锁导航 |

---

## 本地手动打包（Windows PowerShell）

```powershell
.\tools\pack.ps1
```

推送 `scripts/magpie-dashboard/**` 到 `main` 后，GitHub Actions 会自动重新打包并更新 `dist/magpie-dashboard.scripting`。
