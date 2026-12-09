# Magpie 路由业务上下文（MAGPIE_ROUTING_CONTEXT）

> 同步自用户 2026-12-06 定版的 Magpie `Auto` 路由组配置，便于后续开发 Magpie Dashboard 的分组统计、池余量预警、意图分布可视化与算法评分校准。

---

## 1. `group/auto` 全局策略

- **用途**：Codex 主路由组
- **分类器**：`typesafe/jev-latest`（`intent-sure=0.25`, `classify-image=yes`, `review=none`）
- **粘滞与推理**：`stays=auto`, `effort=auto`, `levels=none,low,medium,high,xhigh,max`
- **质量铁律**：「宁缺毋滥」—— 严禁将真实编码或严肃工程路由至 Flash 模型；所有 12 条意图规则均配置严格**跨池兜底**。

---

## 2. 13 成员跨池交错顺位（8 个独立账号池）

| 顺位 | 成员 ID | 所属池与配额特征 |
| --- | --- | --- |
| #1 | `codex/gpt-6.2-sol` | OpenAI 池（默认 `0/none` 兜底主力） |
| #2 | `agy-cli/gemini-4-neon` | Gemini 池（4 个 Gemini AI Pro 账号，Neon/Hydrogen/Carbon 共享） |
| #3 | `group/minimax-m4` | MiniMax 池（7 账号，消耗速度约 DeepSeek 的 3 倍） |
| #4 | `codex/gpt-6.2-astra` | OpenAI 池（高配额消耗，专攻疑难硬骨头） |
| #5 | `group/deepseek-v4.1-flash` | DeepSeek 池（6 供应商，吞吐体量最大） |
| #6 | `agy-cli/gemini-4-hydrogen` | Gemini 池 |
| #7 | `codex/gpt-6.1-terra` | OpenAI 池 |
| #8 | `group/auto-zai-glm-5-3-flash` | GLM 池（每日上限） |
| #9 | `agy-cli/gemini-4-carbon` | Gemini 池 |
| #10 | `agy-cli/claude-sonnet-5-5` | Claude 池（最稀缺，与 Opus 共享） |
| #11 | `agy-cli/claude-opus-5-5` | Claude 池（最稀缺） |
| #12 | `zed/gpt-6-luna` | Zed 池 |
| #13 | `group/hy4-flash` | Tencent 5–6 免费账号（子组锁定 `low`/`none`，仅作辅助与 GLM/DeepSeek 兜底） |

---

## 3. 12 条意图分流规则与跨池兜底链

1. **GUI / 浏览器操作** → `GPT-6.1 Terra`（`medium`）→ 兜底：`Hydrogen` → `minimax-m4`
2. **音视频 / PDF / 多模态 / 轻创意** → `Gemini 4 Hydrogen`（`Auto`）→ 兜底：`minimax-m4` → `Terra`
3. **极速检索 / 符号查询** → `GPT-6 Luna`（`low`）→ 兜底：`deepseek-v4.1-flash` → `hy4-flash`
4. **高质量写作 / 报告 / PPT** → `Claude Sonnet 5.5`（`Auto`）→ 兜底：`Hydrogen` → `minimax-m4`
5. **UI / 前端 / 视觉 / 3D / 单页工具** → `group/minimax-m4`（`Auto`）→ 兜底：`Sonnet 5.5` → `Hydrogen`
6. **长篇小说剧本 / 安全攻防 / 遗留整库** → `Gemini 4 Carbon`（`high`）→ 兜底：`Opus 5.5` → `Astra`
7. **反复失败的疑难 Bug / 死锁 / 内存泄漏 / 形式化证明** → `GPT-6.2 Astra`（`max`）→ 兜底：`Neon` → `Opus 5.5`
8. **不可逆核心架构 / 数据模型 / 最终审计** → `Claude Opus 5.5`（`high`）→ 兜底：`Neon` → `Astra`
9. **大型仓库 / 重构 / CI-CD / 多智能体 / 深度研究** → `Gemini 4 Neon`（`Auto`）→ 兜底：`Sol` → `minimax-m4`
10. **日常与中高级编码 / 调试 / 测试 / 网络代理配置** → `GPT-6.2 Sol`（`Auto`）→ 兜底：`Neon` → `minimax-m4`
11. **严格非代码模板 / JSON / 备忘 / 周报 / SOP / 校对** → `GLM-5.3 Flash`（`Auto`）→ 兜底：`hy4-flash` → `deepseek-v4.1-flash`
12. **低风险问答 / 学习 / 头脑风暴 / 日常邮件 / 翻译** → `DeepSeek V4.1 Flash`（`Auto`）→ 兜底：`hy4-flash`

---

## 4. 对脚本看板开发的指导意义

- 候选池中同属一个池/提供商的多个账号（如 Gemini 4 账号、MiniMax 7 账号、DeepSeek 6 供应商）在实时路由界面**必须按提供商合并**，避免顺位列表被重复卡片刷屏。
- 稀缺池（Claude、OpenAI Astra）与日限池（GLM）在额度雷达中应重点突出低余量预警。
