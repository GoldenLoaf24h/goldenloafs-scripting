import { Transition as ScriptingTransition, withAnimation } from "scripting"

let reducedMotion = false
const curveCache = new Map<string, Animation>()
const transitionCache = new Map<string, ReturnType<typeof ScriptingTransition.opacity>>()

export function setReducedMotion(value: boolean): void {
  reducedMotion = value
}

export function isReducedMotion(): boolean {
  return reducedMotion
}

function getCurve(key: string, factory: () => Animation): Animation | undefined {
  try {
    if (reducedMotion || typeof Animation === "undefined") return undefined
    let anim = curveCache.get(key)
    if (!anim) {
      anim = factory()
      curveCache.set(key, anim)
    }
    return anim
  } catch {
    return undefined
  }
}

function symmetricTransition(x: number, y: number) {
  if (reducedMotion) return undefined
  const key = `${x}:${y}`
  const existing = transitionCache.get(key)
  if (existing) return existing
  const native =
    (globalThis as typeof globalThis & { Transition?: typeof ScriptingTransition }).Transition ??
    ScriptingTransition
  if (typeof native?.offset !== "function") return undefined
  const t = native.offset({ x, y }).combined(native.opacity())
  transitionCache.set(key, t)
  return t
}

export const Motion = {
  heroSpring(): Animation | undefined {
    return getCurve("hero", () =>
      Animation.spring({ response: 0.42, dampingFraction: 0.82, blendDuration: 0.12 })
    )
  },

  fluidProgress(): Animation | undefined {
    return getCurve("progress", () =>
      Animation.spring({ response: 0.50, dampingFraction: 0.84, blendDuration: 0.10 })
    )
  },

  disclosure(): Animation | undefined {
    return getCurve("disclosure", () =>
      Animation.spring({ response: 0.34, dampingFraction: 0.80, blendDuration: 0.08 })
    )
  },

  tactile(): Animation | undefined {
    return getCurve("tactile", () =>
      Animation.spring({ response: 0.28, dampingFraction: 0.78, blendDuration: 0.06 })
    )
  },

  metricRoll(): Animation | undefined {
    return getCurve("metric", () => Animation.smooth({ duration: 0.34 }))
  },

  disclosureTransition() {
    return symmetricTransition(0, -6)
  },

  bannerTransition() {
    return symmetricTransition(0, -10)
  },

  panelTransition(dx: number) {
    return symmetricTransition(dx, 0)
  },
}

export function runWithSpring(update: () => void, anim?: Animation): void {
  const active = anim ?? Motion.heroSpring()
  if (active && !reducedMotion && typeof withAnimation === "function") {
    withAnimation(active, update)
  } else {
    update()
  }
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
