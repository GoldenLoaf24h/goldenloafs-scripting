# Scripting iOS UI、动效与性能实战手册

> 结合官方 `Scripting Documentation.zip`（`animation` / `matched_transition_source` / `content_transition` / `liquid_glass` / `charts`）与 Magpie Dashboard v5.0.0 真机工程实践整理。

---

## 1. 动画曲线（`Animation` & `withAnimation`）

Scripting 对齐 SwiftUI 动画模型，常用工厂方法：

| 工厂方法 | 适用场景 |
| --- | --- |
| `Animation.spring({ response, dampingFraction, blendDuration })` | 主卡片/弹性生长/手风琴展开（推荐作为主力曲线） |
| `Animation.smooth({ duration, extraBounce })` | 柔和丝滑的数字/状态过渡 |
| `Animation.snappy({ duration, extraBounce })` | 轻快利落的开关与 Chip 交互 |
| `Animation.bouncy({ duration, extraBounce })` | 强调回弹的按钮与弹出反馈 |
| `Animation.easeInOut({ duration })` / `easeOut` / `easeIn` / `linear` | 光纤脉冲、呼吸光晕、线性进度 |

### 推荐预设曲线（见 `utils/motion.ts`）
- `heroSpring`: `spring({ response: 0.44, dampingFraction: 0.80, blendDuration: 0.12 })`
- `chartGrow`: `spring({ response: 0.64, dampingFraction: 0.78, blendDuration: 0.10 })`（图表/圆环/柱状图从无到有生长）
- `disclosure`: `spring({ response: 0.36, dampingFraction: 0.78, blendDuration: 0.08 })`（手风琴展开与箭头旋转）
- `tactile`: `spring({ response: 0.25, dampingFraction: 0.74, blendDuration: 0.05 })`（分段选择器与微交互）
- `energyPulse`: `easeInOut({ duration: 0.78 })`（实时拓扑流光与雷达脉冲）

> **最佳实践**：用 `Map` 缓存 `Animation` 与 `Transition` 实例，避免每次渲染重复创建桥接对象；遵循系统/用户「减弱动态效果（`reduceMotion`）」开关。

---

## 2. 双向 Hero-Zoom 页面转场（iOS 18.0+）

实现「点击卡片放大进入 → 手势/返回精准缩回原卡片」必须同时满足 **4 个条件**：
1. 源视图绑定 `matchedTransitionSource={{ id: "unique-id", namespace }}`。
2. 目标页面绑定 `navigationTransition={{ type: "zoom", namespace, sourceID: "unique-id" }}`。
3. `sourceID` 与 `matchedTransitionSource.id` **完全一致**，且同一 `namespace` 内唯一。
4. 两者共享同一个由 `NamespaceReader` 注入的 `namespace`，并通过 `NavigationStack` 推入（**不能**用 `TabView` 切 Tab 替代）。

---

## 3. 内容过渡（`contentTransition`）

用于视图内部内容更新的平滑过渡（区别于进出场的 `transition`）：
- `"numericText"` / `"numericTextCountsUp"` / `"numericTextCountsDown"`：金额、调用数、耗时等数字滚动变化（配合 `monospacedDigit={true}` 避免抖动）。
- `"symbolEffect"` / `"symbolEffectReplace"`：SF Symbols 图标状态切换。
- `"interpolate"` / `"opacity"`：图形颜色或文本淡入淡出。

---

## 4. iOS 26 Liquid Glass（液态玻璃）

官方支持的 Liquid Glass 修饰符（面向 iOS 26+，旧系统需做版本探测降级）：
- `glassEffect`: `boolean | UIGlass | Shape | { glass: UIGlass; shape: Shape }`
- 常用链式配置：`UIGlass.regular().interactive(true)`
- `glassEffectTransition` / `glassEffectID` / `glassEffectUnion`：支持玻璃材质的几何匹配过渡与多视图融合。

---

## 5. 图表与进度条「从无到有」生长模式

Scripting 原生支持 `Chart`（`AreaChart`、`LineChart`、`BarChart`、`Donut`、`Pie`、`HeatMap`、`ChartOverlay`）。实现首屏从 0 弹性生长的稳定方案：
- **圆环**：`Circle` + `trim={{ from: 0, to: displayed }}` + `rotationEffect={-90}` + `animation={{ animation: Motion.chartGrow(), value: displayed }}`。
- **横向进度条**：双层 `Capsule` + 前景 `scaleEffect={{ x: displayed, y: 1, anchor: "leading" }}`。
- **垂直柱状图**：`RoundedRectangle` + `scaleEffect={{ x: 1, y: displayed, anchor: "bottom" }}`。
- **原生 Chart 容器**：外包 `AnimatedChartReveal`（`scaleEffect={{ x: 1, y: revealed ? 1 : 0.08, anchor: "bottom" }}` + `opacity`）。
- **交错延迟**：在叶子组件 `useEffect` 内使用 `setTimeout(() => setRevealed(true), 32 + delayMs)` 并在 unmount 时 `clearTimeout`，跨版本 100% 可靠。

---

## 6. 列表与性能铁律

1. **可展开手风琴绝不拆成多行 `List` Cell**：放进单个 `VStack {...insetListRowProps()}` 中，配合 `SurfaceCard` + `clipped={true}` + `Motion.drawerTransition()`，彻底消除 SwiftUI `List` 单元格跳变。
2. **严禁多定时器并跑**：同屏实时动效合并为单一主时钟，空闲（无流式请求或切后台）时 `clearInterval` 零唤醒。
3. **数据层引用短路**：网络轮询结构签名不变时返回同一个对象引用（`===`），让 React 跳过整棵树 Diff。
4. **触觉反馈克制分级**：轻点导航用 `HapticFeedback.lightImpact()`，分段/展开用 `selectionChanged()`，操作成功/失败用 `notificationSuccess()` / `notificationError()`。
