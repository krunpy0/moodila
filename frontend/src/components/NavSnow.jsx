import { useRef, useState } from 'react'

const initialSnow = [
  { id: 1, x: 0.32, size: 23 },
  { id: 2, x: 0.8, size: 30 },
]

function position(x, size, width) {
  const edge = (size / 2 + 6) / width
  return Math.max(edge, Math.min(1 - edge, x))
}

export default function NavSnow() {
  const [balls, setBalls] = useState(initialSnow)
  const drag = useRef(null)
  const nextId = useRef(3)

  function start(event) {
    if (drag.current || event.button !== 0) return
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - left) / width
    const hit = balls.find(ball => ball.id === Number(event.target.dataset.ball))
    const ball = hit ?? { id: nextId.current++, x: position(x, 16, width), size: 16 }
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId, before: balls, ball, width,
      startX: event.clientX, startY: event.clientY, lastX: event.clientX, distance: 0,
    }
    setBalls([...balls.filter(item => item !== hit), ball])
  }

  function move(event, release = false) {
    const d = drag.current
    if (!d || d.pointer !== event.pointerId) return
    const lift = Math.max(0, d.startY - event.clientY)
    if (lift < 16) d.distance += Math.abs(event.clientX - d.lastX)
    d.lastX = event.clientX
    const size = Math.min(46, d.ball.size + d.distance / 7)
    const x = position(d.ball.x + (event.clientX - d.startX) / d.width, size, d.width)
    const others = d.before.filter(item => item !== d.ball)
    if (!release) {
      setBalls([...others, { ...d.ball, x, size, lift }])
      return
    }

    drag.current = null
    if (lift >= 64) {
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
    setBalls(drag.current.before)
    drag.current = null
  }

  return (
    <div aria-hidden="true" className="nav-snow" onPointerDown={start}
      onPointerMove={event => move(event)} onPointerUp={event => move(event, true)}
      onLostPointerCapture={cancel} onPointerCancel={cancel}>
      {balls.map(({ id, x, size, lift = 0 }) => (
        <span key={id} data-ball={id} style={{
          left: x * 100 + '%', width: size, height: size, bottom: lift + 6,
          opacity: lift >= 64 ? 0.35 : 1,
        }} />
      ))}
    </div>
  )
}
