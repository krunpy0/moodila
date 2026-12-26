const delay = 500
const refill = 36000
export const fullSnow = Array(96).fill(-Infinity)

export function depth(takenAt, now) {
  return Math.min(1, Math.max(0, (now - takenAt - delay) / refill))
}

// Sweep the entire segment between pointer events, even on a fast swipe.
export function collectSnow(track, from, to, width, size, now) {
  const radius = Math.max(10, size / 2)
  const cellWidth = width / track.length
  let area = Math.PI * (size / 2) ** 2
  const next = track.map((takenAt, i) => {
    const x = (i + 0.5) * cellWidth
    if (x < Math.min(from, to) * width - radius ||
        x > Math.max(from, to) * width + radius) return takenAt
    area += depth(takenAt, now) * cellWidth * snowHeight(i) * .58
    return now
  })
  return { track: next, size: Math.min(44, 2 * Math.sqrt(area / Math.PI)) }
}

// The thin rim stays on the bar even when all loose snow has been picked up.
export function snowHeight(i) {
  return 8 + 1.1 * Math.sin(i * .19) + .65 * Math.cos(i * .46) + .3 * Math.sin(i * .91)
}

export function snowOutline(track, now) {
  const heights = track.map((time, i) => 10 - snowHeight(i) * depth(time, now))
  let path = 'M0 11 L0 ' + heights[0]
  for (let i = 1; i < heights.length; i++) {
    path += ' Q' + (i - .5) + ' ' + heights[i - 1] + ' ' + i + ' ' + (heights[i - 1] + heights[i]) / 2
  }
  return path + ' L' + heights.length + ' ' + heights.at(-1) + ' V11 Z'
}

// Push neighbours in travel order so a fast swipe cannot skip a ball.
export function rollSnow(state, id, target, width, now) {
  const ball = state.balls.find(item => item.id === id)
  const direction = target >= ball.x ? 1 : -1
  const { track, size } = collectSnow(state.track, ball.x, target, width, ball.size, now)
  const moving = { id, x: target, size }
  const others = state.balls.filter(item => item !== ball)
    .sort((a, b) => direction * (a.x - b.x))
  let front = moving
  const balls = others.map(item => {
    if ((item.x - ball.x) * direction < 0) return item
    const limit = front.x + direction * (front.size + item.size) / (2 * width)
    if ((item.x - limit) * direction >= 0) return item
    front = { ...item, x: limit }
    return front
  })
  balls.push(moving)
  return { track, balls: balls.filter(item => item.x >= 0 && item.x <= 1) }
}
