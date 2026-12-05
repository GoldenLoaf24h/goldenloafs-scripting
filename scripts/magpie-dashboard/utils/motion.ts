/**
 * 高级非线性物理动效曲线库
 * 遵循「克制、有物理质感、绝不喧宾夺主」原则：
 * - surfaceSpring: 有重量感的阻尼弹簧，适合液态玻璃切换与卡片展开
 * - fluidProgress: 平滑液体充盈曲线，适合环形液位、进度条与图表更新
 * - tactileTap: 干脆克制的微回弹，适合胶囊筛选与开关切换
 * - metricRoll: 丝滑数字滚动节奏，配合 contentTransition="numericText"
 */

function safeAnim(factory: () => Animation): Animation | undefined {
  try {
    if (typeof Animation === "undefined") return undefined
    return factory()
  } catch {
    return undefined
  }
}

export const Motion = {
  surfaceSpring(): Animation | undefined {
    return safeAnim(() =>
      Animation.interpolatingSpring({
        mass: 1.0,
        stiffness: 250,
        damping: 27,
      })
    )
  },

  fluidProgress(): Animation | undefined {
    return safeAnim(() =>
      Animation.spring({
        response: 0.56,
        dampingFraction: 0.86,
        blendDuration: 0.14,
      })
    )
  },

  tactileTap(): Animation | undefined {
    return safeAnim(() =>
      Animation.snappy({
        duration: 0.28,
        extraBounce: 0.04,
      })
    )
  },

  metricRoll(): Animation | undefined {
    return safeAnim(() =>
      Animation.smooth({
        duration: 0.42,
      })
    )
  },

  cardReveal(index: number): Animation | undefined {
    const delaySec = Math.min(Math.max(0, index) * 0.045, 0.28)
    return safeAnim(() =>
      Animation.spring({
        response: 0.5,
        dampingFraction: 0.88,
      }).delay(delaySec)
    )
  },

  quietPulse(): Animation | undefined {
    return safeAnim(() =>
      Animation.smooth({ duration: 1.35 }).repeatForever(true)
    )
  },
}

export function runWithSpring(update: () => void, anim?: Animation): void {
  try {
    if (typeof withAnimation === "function") {
      const curve = anim ?? Motion.surfaceSpring()
      if (curve) {
        withAnimation(curve, update)
        return
      }
      withAnimation(update)
      return
    }
  } catch {
    // fall through
  }
  update()
}

export function hapticLight(): void {
  try {
    HapticFeedback.lightImpact()
  } catch {}
}

export function hapticSuccess(): void {
  try {
    HapticFeedback.notificationSuccess()
  } catch {}
}

export function hapticError(): void {
  try {
    HapticFeedback.notificationError()
  } catch {}
}

export function hapticSelection(): void {
  try {
    if (typeof (HapticFeedback as unknown as { selectionChanged?: () => void }).selectionChanged === "function") {
      ;(HapticFeedback as unknown as { selectionChanged: () => void }).selectionChanged()
    } else {
      HapticFeedback.lightImpact()
    }
  } catch {}
}
