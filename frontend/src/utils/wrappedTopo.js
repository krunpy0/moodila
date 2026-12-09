// Deterministic "emotional topography": closed, smooth contour lines.
// Paths are plain SVG path strings, so the same data feeds both inline SVG and Canvas Path2D.

export function mulberry32(seed) {
  let a = Math.trunc(seed) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n) => Math.round(n * 10) / 10

/** Smooth closed blob (Catmull-Rom converted to cubic Béziers). */
export function blobPath(cx, cy, radius, { seed = 1, wobble = 0.12, points = 9, squash = 1, rotate = 0 } = {}) {
  const random = mulberry32(seed)
  const pts = []
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2 + rotate
    const r = radius * (1 + (random() * 2 - 1) * wobble)
    pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r * squash])
  }
  return smoothClosedPath(pts)
}

function smoothClosedPath(pts) {
  const n = pts.length
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n]
    const p1 = pts[i]
    const p2 = pts[(i + 1) % n]
    const p3 = pts[(i + 2) % n]
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += `C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2[0])} ${f(p2[1])}`
  }
  return `${d}Z`
}

/**
 * Nested contour rings that share a common silhouette, like height lines on a map.
 * Returns an array of path strings, from innermost to outermost.
 */
export function topoRings({ cx, cy, minRadius, maxRadius, rings = 6, seed = 1, wobble = 0.14, squash = 0.86, points = 9 }) {
  const base = mulberry32(seed)
  const baseNoise = Array.from({ length: points }, () => base() * 2 - 1)
  const out = []
  for (let ring = 0; ring < rings; ring += 1) {
    const t = rings === 1 ? 0 : ring / (rings - 1)
    const radius = minRadius + (maxRadius - minRadius) * t
    const ringRandom = mulberry32(seed * 31 + ring * 7 + 3)
    const pts = []
    for (let i = 0; i < points; i += 1) {
      const angle = (i / points) * Math.PI * 2
      const noise = baseNoise[i] * 0.75 + (ringRandom() * 2 - 1) * 0.25
      const r = radius * (1 + noise * wobble * (0.55 + t * 0.6))
      pts.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r * squash])
    }
    out.push(smoothClosedPath(pts))
  }
  return out
}

/** Full-bleed topographic field used by backdrops and exported cards. */
export function topoField(width, height, seed = 1, layers = 3) {
  const result = []
  for (let layer = 0; layer < layers; layer += 1) {
    const random = mulberry32(seed + layer * 101)
    result.push(
      topoRings({
        cx: width * (0.25 + random() * 0.5),
        cy: height * (0.2 + random() * 0.6),
        minRadius: Math.min(width, height) * (0.12 + layer * 0.03),
        maxRadius: Math.min(width, height) * (0.5 + layer * 0.14),
        rings: 5 + (layer % 2),
        seed: seed + layer * 13,
        squash: 0.7 + random() * 0.35,
      }),
    )
  }
  return result
}

/** Smooth open curve through points (Catmull-Rom converted to cubic Béziers). */
export function smoothLinePath(points) {
  if (points.length === 0) return ''
  if (points.length === 1) return `M${f(points[0][0])} ${f(points[0][1])}`
  let d = `M${f(points[0][0])} ${f(points[0][1])}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(points.length - 1, i + 2)]
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += `C${f(c1x)} ${f(c1y)} ${f(c2x)} ${f(c2y)} ${f(p2[0])} ${f(p2[1])}`
  }
  return d
}
