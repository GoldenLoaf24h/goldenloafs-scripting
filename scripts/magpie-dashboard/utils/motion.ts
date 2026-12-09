import { Transition as ScriptingTransition, withAnimation } from "scripting"

let reducedMotion = false
const curveCache = new Map<string, Animation>()
const transitionCache = new Map<string, ReturnType<typeof ScriptingTransition.opacity>>()

/**
 * Quantized wave reveal scheduler: collapses dozens of per-component setTimeout timers
 * into 16ms ProMotion synchronized wave buckets, reducing timer & React commit overhead.
 */
const revealBuckets = new Map<number, { timer: ReturnType<typeof setTimeout>; cbs: Set<() => void> }>()

export function scheduleReveal(delayMs: number, cb: () => void): () => void {
  const bucketMs = 16 + Math.min(128, Math.max(0, Math.round(delayMs / 16) * 16))
  let bucket = revealBuckets.get(bucketMs)
  if (!bucket) {
    const cbs = new Set<() => void>()
    const timer = setTimeout(() => {
      revealBuckets.delete(bucketMs)
      for (const fn of cbs) {
        try {
          fn()
        } catch {}
      }
      cbs.clear()
    }, bucketMs)
    bucket = { timer, cbs }
    revealBuckets.set(bucketMs, bucket)
  }
  bucket.cbs.add(cb)
  return () => {
    const cur = revealBuckets.get(bucketMs)
    if (!cur) return
    cur.cbs.delete(cb)
    if (cur.cbs.size === 0) {
      clearTimeout(cur.timer)
      revealBuckets.delete(bucketMs)
    }
  }
}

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

function getNativeTransition() {
  return (
    (globalThis as typeof globalThis & { Transition?: typeof ScriptingTransition }).Transition ??
    ScriptingTransition
  )
}

function symmetricTransition(x: number, y: number) {
  if (reducedMotion) return undefined
  const key = `offset:${x}:${y}`
  const existing = transitionCache.get(key)
  if (existing) return existing
  const native = getNativeTransition()
  if (typeof native?.offset !== "function") return undefined
  const t = native.offset({ x, y }).combined(native.opacity())
  transitionCache.set(key, t)
  return t
}

export const Motion = {
  /** Primary card / hero state transitions with refined spring physics */
  heroSpring(): Animation | undefined {
    return getCurve("hero", () =>
      Animation.spring({ response: 0.34, dampingFraction: 0.84, blendDuration: 0.08 })
    )
  },

  /** Zero-to-target entrance spring for charts, rings, gauges, and vertical bars */
  chartGrow(): Animation | undefined {
    return getCurve("chartGrow", () =>
      Animation.spring({ response: 0.42, dampingFraction: 0.82, blendDuration: 0.08 })
    )
  },

  /** Fluid spring for live metric updates and progress bars */
  fluidProgress(): Animation | undefined {
    return getCurve("progress", () =>
      Animation.spring({ response: 0.36, dampingFraction: 0.84, blendDuration: 0.08 })
    )
  },

  /** Silky spring for accordion expand/collapse and chevron rotation */
  disclosure(): Animation | undefined {
    return getCurve("disclosure", () =>
      Animation.spring({ response: 0.28, dampingFraction: 0.82, blendDuration: 0.06 })
    )
  },

  /** Crisp tactile spring for chips, segmented switches, and press feedback */
  tactile(): Animation | undefined {
    return getCurve("tactile", () =>
      Animation.spring({ response: 0.20, dampingFraction: 0.78, blendDuration: 0.04 })
    )
  },

  /** Fluid ease-in-out curve for live radar aura & fiber-optic energy conduit */
  energyPulse(): Animation | undefined {
    return getCurve("energyPulse", () =>
      typeof Animation.easeInOut === "function"
        ? Animation.easeInOut({ duration: 0.78 })
        : Animation.smooth({ duration: 0.78 })
    )
  },

  /** Smooth rolling numeric text transition */
  metricRoll(): Animation | undefined {
    return getCurve("metric", () => Animation.smooth({ duration: 0.26 }))
  },

  /** Silky top-anchored scale + fade transition for expandable drawers */
  drawerTransition() {
    if (reducedMotion) return undefined
    const key = "drawer:top"
    const existing = transitionCache.get(key)
    if (existing) return existing
    const native = getNativeTransition()
    if (typeof native?.scale === "function" && typeof native?.opacity === "function") {
      try {
        const t = native.scale({ scale: 0.96, anchor: "top" }).combined(native.opacity())
        transitionCache.set(key, t)
        return t
      } catch {}
    }
    return symmetricTransition(0, -8)
  },

  /** Bidirectional slide + fade transition for disclosures */
  disclosureTransition() {
    return symmetricTransition(0, -6)
  },

  /** Bidirectional top-down banner entrance & exit */
  bannerTransition() {
    return symmetricTransition(0, -10)
  },

  /** Bidirectional horizontal panel swap */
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

export function hapticMedium(): void {
  try {
    if (typeof (HapticFeedback as unknown as { mediumImpact?: () => void }).mediumImpact === "function") {
      ;(HapticFeedback as unknown as { mediumImpact: () => void }).mediumImpact()
    } else {
      HapticFeedback.lightImpact()
    }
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
