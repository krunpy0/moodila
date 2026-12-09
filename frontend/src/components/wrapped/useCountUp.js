import { useEffect, useState } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY).matches : false))
  useEffect(() => {
    if (!window.matchMedia) return undefined
    const media = window.matchMedia(QUERY)
    const onChange = (event) => setReduced(event.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return reduced
}

const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4)

/** Eased odometer counter. Returns the target immediately when motion is reduced. */
export default function useCountUp(target, { duration = 900, delay = 0, decimals = 0 } = {}) {
  const reduced = usePrefersReducedMotion()
  const [value, setValue] = useState(0)

  useEffect(() => {
    if (reduced || !Number.isFinite(target)) return undefined
    let frame = 0
    let timer = 0
    const factor = 10 ** decimals
    const run = () => {
      const start = performance.now()
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration)
        setValue(Math.round(target * easeOutQuart(progress) * factor) / factor)
        if (progress < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    timer = window.setTimeout(run, delay)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [target, duration, delay, decimals, reduced])

  return reduced || !Number.isFinite(target) ? target : value
}
