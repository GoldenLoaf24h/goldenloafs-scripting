# GoldenLoaf's Scripting Scripts

个人专用的 iOS [Scripting](https://scripting.fun) 脚本开发与分发仓库：保留可编辑 TypeScript / TSX 源码，同时在 `dist/` 下提供可直接导入的 `.scripting` 成品包。

## 脚本目录

| 脚本 | 版本 | 说明 | Raw 导入包（`.scripting`） | 远程源（支持自动更新） |
| --- | --- | --- | --- | --- |
| **Magpie 看板** (`magpie-dashboard`) | `1.0.0` | Magpie 远程监控与管控看板：实时脉搏、订阅额度、路由省钱战报、上下文健康体检与透明液态玻璃桌面小组件 | [magpie-dashboard.scripting](https://raw.githubusercontent.com/GoldenLoaf24h/goldenloafs-scripting/main/dist/magpie-dashboard.scripting) | [`scripts/magpie-dashboard`](https://github.com/GoldenLoaf24h/goldenloafs-scripting/tree/main/scripts/magpie-dashboard) |

## 导入方式

1. **Raw 包直接导入（推荐）**：复制上表中的 Raw 链接，在 Scripting App 中选择从 URL 导入，或在 iOS Safari 打开下载后用 Scripting 打开。
2. **远程源自动更新**：在 Scripting 的脚本「远程资源」中填入对应 `scripts/<name>` 的 GitHub 目录地址，即可按版本检查更新。

### Magpie 看板首次连接

- 本公开仓库不包含任何个人域名、Cookie 或密钥。
- 导入后打开脚本进入「看板设置」，直接粘贴完整的 `https://<你的控制台域名>/?k=<密钥>` 链接，脚本会自动拆分地址与密钥并仅写入 iOS Keychain。

## 目录规范与打包

```text
.
├── scripts/          # 各脚本源码目录（每个子目录需包含 script.json 与入口文件）
│   └── magpie-dashboard/
├── dist/             # 打包生成的 .scripting 文件（无空格文件名，直接对应 raw 链接）
│   └── magpie-dashboard.scripting
└── tools/
    └── pack.ps1      # 打包脚本
```

新增或修改脚本后，在仓库根目录运行打包脚本即可同步更新 `dist/`：

```powershell
# 打包全部脚本
pwsh -File .\tools\pack.ps1

# 仅打包单个脚本
pwsh -File .\tools\pack.ps1 -Name magpie-dashboard
```
