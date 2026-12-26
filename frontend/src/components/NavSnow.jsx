import { useEffect, useRef, useState } from 'react'
import { collectSnow, depth, fullSnow } from '../utils/navSnow'

function position(x, size, width) {
  const edge = (size / 2 + 6) / width
  return Math.max(edge, Math.min(1 - edge, x))
}

export default function NavSnow() {
  const [balls, setBalls] = useState([])
  const [track, setTrack] = useState(fullSnow)
  const [now, setNow] = useState(0)
  const recovering = track.some(time => depth(time, now) < 1)
  useEffect(() => {
    if (!recovering) return
    const timer = setInterval(() => setNow(performance.now()), 80)
    return () => clearInterval(timer)
  }, [recovering])
  const drag = useRef(null)
  const nextId = useRef(1)

  function start(event) {
    if (drag.current || event.button !== 0) return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - left) / width
    const hit = balls.find(ball => ball.id === Number(event.target.dataset.ball))
    const ball = hit ?? { id: nextId.current++, x: position(x, 12, width), size: 0 }
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId, before: balls, ball, width,
      startX: event.clientX, startY: event.clientY, originalTrack: track,
      track, lastX: ball.x, size: ball.size,
    }
    move(event)
  }

  function move(event, release = false) {
    const d = drag.current
    if (!d || d.pointer !== event.pointerId) return
    const lift = Math.max(0, d.startY - event.clientY)
    const target = d.ball.x + (event.clientX - d.startX) / d.width
    const contact = position(target, d.size, d.width)
    if (lift < 16 || (release && lift < 64)) {
      const time = performance.now()
      const collected = collectSnow(d.track, d.lastX ?? contact, contact, d.width, d.size, time)
      d.track = collected.track
      d.size = collected.size
      setTrack(d.track)
      setNow(time)
      d.lastX = contact
    } else {
      d.lastX = null
    }
    const size = d.size
    const x = position(target, size, d.width)
    const others = d.before.filter(item => item !== d.ball)
    if (!release) {
      setBalls([...others, { ...d.ball, x, size, lift }])
      return
    }

    drag.current = null
    if (lift >= 64 || size < 1) {
      setBalls(others)
      return
    }
    // Combine overlapping clumps, including neighbours reached as the ball grows.
    let diameter = size
    let center = x
    while (true) {
      const index = others.findIndex(item =>
        Math.abs(item.x - center) * d.width < (item.size + diameter) / 2)
      if (index === -1) break
      const [item] = others.splice(index, 1)
      diameter = Math.min(46, Math.hypot(diameter, item.size))
      center = position(center, diameter, d.width)
    }
    setBalls([...others, { id: d.ball.id, x: center, size: diameter }])
  }

  function cancel(event) {
    if (drag.current?.pointer !== event.pointerId) return
    setTrack(drag.current.originalTrack)
    setBalls(drag.current.before)
    drag.current = null
  }

  return (
    <div aria-hidden="true" className="nav-snow" onPointerDown={start}
      onPointerMove={event => move(event)} onPointerUp={event => move(event, true)}
      onLostPointerCapture={cancel} onPointerCancel={cancel}>
      <div className="nav-snow-cover" style={{
        maskImage: recovering
          ? 'linear-gradient(to right, ' + track.map(time => 'rgb(0 0 0 / ' + depth(time, now) + ')').join(',') + ')'
          : 'none',
      }} />
      {balls.map(({ id, x, size, lift = 0 }) => (
        <span key={id} data-ball={id} style={{
          left: x * 100 + '%', width: size, height: size, bottom: lift + 6,
          opacity: lift >= 64 ? 0.35 : 1,
        }} />
      ))}
    </div>
  )
}
