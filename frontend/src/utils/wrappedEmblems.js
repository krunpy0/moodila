// Flat editorial emblems drawn on a 64x64 grid. Stroke only, no raster images.
// Shared by inline SVG (WrappedEmblems.jsx) and Canvas export (Path2D).

const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`

export const EMBLEM_PATHS = {
  quiet_harbor: [
    'M28 44L30 24H34L36 44Z',
    'M29 24L32 18L35 24',
    'M22 20H26M38 20H42',
    'M8 50q6-5 12 0t12 0t12 0t12 0',
    'M14 57q6-4 12 0t12 0t12 0',
  ],
  roller_coaster: [
    'M6 42C12 14 22 14 28 36S44 58 52 24',
    'M52 8l1.8 4 4.2.4-3.2 2.8 1 4.2-3.8-2.2-3.8 2.2 1-4.2L46 12.4l4.2-.4Z',
  ],
  night_chronicler: [
    'M42 20A18 18 0 1 0 46 42A14 14 0 0 1 42 20Z',
    'M50 14v6M47 17h6',
    'M14 14v4M12 16h4',
    'M52 44v4M50 46h4',
  ],
  morning_writer: [
    'M10 44H54',
    'M20 44A12 12 0 0 1 44 44',
    'M32 24v-7M18 30l-5-5M46 30l5-5',
    'M16 52H48',
  ],
  voice_of_the_moment: [
    circle(32, 32, 26),
    'M20 27v10M26 21v22M32 15v34M38 21v22M44 27v10',
  ],
  visual_archivist: [
    'M12 22V12H22M42 12H52V22M52 42V52H42M22 52H12V42',
    circle(32, 32, 9),
    circle(32, 32, 3),
    'M32 23l6 9M41 32l-6 9M32 41l-6-9M23 32l6-9',
  ],
  deep_writer: [
    'M32 18C26 14 16 14 10 17V46C16 43 26 43 32 47C38 43 48 43 54 46V17C48 14 38 14 32 18Z',
    'M32 18V47',
    'M16 25H26M16 31H26M38 25H48M38 31H48',
  ],
  steady_explorer: [
    circle(32, 32, 26),
    'M32 12L38 32L32 52L26 32Z',
    'M12 32H20M44 32H52',
  ],
  // Openness statuses
  open_book: [
    'M32 28C26 24 16 24 10 27V50C16 47 26 47 32 51C38 47 48 47 54 50V27C48 24 38 24 32 28Z',
    'M32 28V51',
    'M32 14V6M20 17L15 11M44 17L49 11',
  ],
  secret_diary: [
    'M18 30H46V54H18Z',
    'M24 30V22a8 8 0 0 1 16 0V30',
    'M32 38v8',
    circle(32, 38, 2),
  ],
  just_listen: [
    'M12 38V32a20 20 0 0 1 40 0V38',
    'M12 36H20V52H12ZM44 36H52V52H44Z',
  ],
  self_reliant: [
    'M14 14H50M18 20H46',
    'M22 20V48M32 20V48M42 20V48',
    'M18 48H46M14 54H50',
  ],
  circle_of_trust: [circle(24, 32, 14), circle(40, 32, 14)],
}

export function emblemKey(templateKey = '') {
  const key = String(templateKey).split('.').pop()
  return EMBLEM_PATHS[key] ? key : 'steady_explorer'
}

export function emblemPaths(templateKey) {
  return EMBLEM_PATHS[emblemKey(templateKey)]
}
