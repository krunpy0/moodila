import { useEffect, useRef } from 'react'
import { haptics } from '../../utils/haptics'
import { isInteractiveTarget, wrappedGestureStep } from '../../utils/wrappedModel'

export default function WrappedGestureSurface({ children, onStep, onPause, direction }) {
  const gesture = useRef(null)
  const timers = useRef([])
  const held = useRef(false)

  function clearTimers() {
    timers.current.forEach(window.clearTimeout)
    timers.current = []
  }
  useEffect(() => clearTimers, [])

  function reset() {
    clearTimers()
    gesture.current = null
    held.current = false
    onPause(false, false)
  }

  function start(event, point, scroll) {
    gesture.current = {
      x: point.clientX,
      y: point.clientY,
      id: point.identifier ?? point.pointerId,
      started: performance.now(),
      scroll,
      scrollTop: scroll?.scrollTop ?? 0,
      maxScroll: scroll ? scroll.scrollHeight - scroll.clientHeight : 0,
    }
    if (scroll) return
    timers.current = [
      window.setTimeout(() => {
        held.current = true
        onPause(true, false)
        haptics.selection()
      }, 180),
      window.setTimeout(() => onPause(true, true), 260),
    ]
    if (point.pointerId != null) event.currentTarget.setPointerCapture(point.pointerId)
  }

  function end(event, point) {
    const current = gesture.current
    if (!current || current.id !== (point.identifier ?? point.pointerId)) return
    const step = held.current ? 0 : wrappedGestureStep({
      dx: point.clientX - current.x,
      dy: point.clientY - current.y,
      elapsed: performance.now() - current.started,
      tapPosition: (point.clientX - event.currentTarget.getBoundingClientRect().left) / event.currentTarget.clientWidth,
      scrollTop: current.scrollTop,
      maxScroll: current.maxScroll,
      scrolled: current.scroll && Math.abs(current.scroll.scrollTop - current.scrollTop) > 2,
    })
    reset()
    if (step) onStep(step)
  }

  function scrollTarget(target) {
    const inner = target.closest?.('[data-scrollable="true"]')
    if (inner && inner.scrollHeight > inner.clientHeight + 2) return inner
    const outer = target.closest?.('.wrapped-story-content')
    return outer && outer.scrollHeight > outer.clientHeight + 2 ? outer : null
  }

  return (
    <div
      data-scrollable="true"
      className={`wrapped-story-content wrapped-slide-enter-${direction}`}
      onPointerDown={(event) => {
        if (event.pointerType === 'touch' || event.button !== 0 || isInteractiveTarget(event.target)) return
        start(event, event, null)
      }}
      onPointerMove={(event) => {
        const current = gesture.current
        if (current?.id === event.pointerId && Math.hypot(event.clientX - current.x, event.clientY - current.y) > 12) clearTimers()
      }}
      onPointerUp={(event) => end(event, event)}
      onPointerCancel={(event) => {
        if (gesture.current?.id === event.pointerId && !gesture.current.scroll) reset()
      }}
      onLostPointerCapture={(event) => {
        if (gesture.current?.id === event.pointerId && !gesture.current.scroll) reset()
      }}
      onTouchStart={(event) => {
        if (event.touches.length !== 1) return reset()
        if (!isInteractiveTarget(event.target)) start(event, event.touches[0], scrollTarget(event.target))
      }}
      onTouchMove={(event) => {
        const current = gesture.current
        const point = event.touches[0]
        if (current && Math.hypot(point.clientX - current.x, point.clientY - current.y) > 12) clearTimers()
      }}
      onTouchEnd={(event) => {
        end(event, event.changedTouches[0])
      }}
      onTouchCancel={reset}
      onContextMenu={(event) => {
        if (gesture.current && !isInteractiveTarget(event.target)) event.preventDefault()
      }}
    >
      {children}
    </div>
  )
}
