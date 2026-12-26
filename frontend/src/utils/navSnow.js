const delay = 1500
const refill = 6000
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
    area += depth(takenAt, now) * cellWidth * 5
    return now
  })
  return { track: next, size: Math.min(46, 2 * Math.sqrt(area / Math.PI)) }
}
