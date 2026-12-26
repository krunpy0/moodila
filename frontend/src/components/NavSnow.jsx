import { useEffect, useRef, useState } from 'react'
import { depth, fullSnow, rollSnow, snowHeight, snowOutline } from '../utils/navSnow'

export default function NavSnow() {
  const [snow, setSnow] = useState({ balls: [], track: fullSnow })
  const [now, setNow] = useState(0)
  const drag = useRef(null)
  const frame = useRef(0)
  const nextId = useRef(1)
  const { track, balls } = snow
  const recovering = track.some(time => depth(time, now) < 1)

  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  useEffect(() => {
    if (!recovering) return
    const timer = setInterval(() => setNow(performance.now()), 100)
    return () => clearInterval(timer)
  }, [recovering])

  function roll(d, x, time) {
    d.snow = rollSnow(d.snow, d.id, x, d.width, time)
    d.x = x
    setSnow(d.snow)
    setNow(time)
    return x >= 0 && x <= 1
  }

  function start(event) {
    if (drag.current || event.button !== 0) return
    cancelAnimationFrame(frame.current)
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - left) / width
    const hit = balls.find(ball => ball.id === Number(event.target.dataset.ball))
      ?? balls.find(ball => Math.abs(ball.x - x) * width < ball.size / 2)
    const ball = hit ?? { id: nextId.current++, x, size: 0 }
    event.currentTarget.setPointerCapture(event.pointerId)
    const time = performance.now()
    drag.current = {
      pointer: event.pointerId, before: snow, id: ball.id, width,
      offset: event.clientX - ball.x * width, time, velocity: 0,
      snow: hit ? snow : { track, balls: [...balls, ball] },
    }
    roll(drag.current, ball.x, time)
  }

  function move(event) {
    const d = drag.current
    if (!d || d.pointer !== event.pointerId) return
    const time = performance.now()
    const x = (event.clientX - d.offset) / d.width
    const elapsed = Math.max(8, time - d.time)
    d.velocity = .35 * d.velocity + .65 * (x - d.x) * d.width / elapsed
    d.time = time
    if (!roll(d, x, time)) drag.current = null
  }

  function release(event) {
    const d = drag.current
    if (!d || d.pointer !== event.pointerId) return
    if (Math.abs(event.clientX - d.offset - d.x * d.width) > .5) move(event)
    if (!drag.current) return
    drag.current = null
    const time = performance.now()
    if (d.snow.balls.some(ball => ball.id === d.id && ball.size < 1)) {
      setSnow({ ...d.snow, balls: d.snow.balls.filter(ball => ball.id !== d.id) })
      return
    }
    if (time - d.time > 90 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    d.time = time
    d.velocity = Math.max(-1.4, Math.min(1.4, d.velocity))
    function coast(timestamp) {
      const dt = Math.max(0, Math.min(40, timestamp - d.time))
      d.time = timestamp
      d.velocity *= Math.exp(-dt / 155)
      if (Math.abs(d.velocity) < .025) return
      if (roll(d, d.x + d.velocity * dt / d.width, timestamp)) {
        frame.current = requestAnimationFrame(coast)
      }
    }
    frame.current = requestAnimationFrame(coast)
  }

  function cancel(event) {
    if (drag.current?.pointer !== event.pointerId) return
    setSnow(drag.current.before)
    drag.current = null
  }

  return (
    <div aria-hidden="true" className="nav-snow" onPointerDown={start}
      onPointerMove={move} onPointerUp={release}
      onLostPointerCapture={cancel} onPointerCancel={cancel}>
      <svg className="nav-snow-cover" viewBox="0 0 96 12" preserveAspectRatio="none">
        <path d={snowOutline(track, now)} fill="currentColor" />
      </svg>
      {balls.map(({ id, x, size }) => {
        const i = Math.min(track.length - 1, Math.floor(x * track.length))
        return (
          <span key={id} data-ball={id} style={{
            left: x * 100 + '%', width: size, height: size,
            bottom: 6 + snowHeight(i) * depth(track[i], now),
            rotate: (x * 720) + 'deg',
          }} />
        )
      })}
    </div>
  )
}
