// Canvas export for Moodila Wrapped cards (no DOM-to-image libraries).
// The pure model/text helpers are testable in Node; drawing needs a 2D canvas.
import { getLocalizedTag, getMoodInfo } from './moods.js'
import {
  archetypeKey,
  barcodeBars,
  clampMood,
  formatDecimal,
  formatNumber,
  monthName,
  resolveTemplate,
  unitText,
} from './wrappedModel.js'

export const CANVAS_FORMATS = {
  stories: { width: 1080, height: 1920 },
  post: { width: 1080, height: 1350 },
}
export const SHARE_TEMPLATES = ['summary', 'book', 'receipt']

const FONT = {
  display: '"Newsreader", Georgia, serif',
  sans: '"Plus Jakarta Sans", Manrope, system-ui, sans-serif',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
}

/* ------------------------------------------------------------------ */
/* Pure helpers                                                         */
/* ------------------------------------------------------------------ */

export function rgba(triplet, alpha = 1) {
  const [r, g, b] = triplet
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function shade(triplet, factor) {
  // factor < 0 darkens towards black, > 0 lightens towards white.
  const target = factor < 0 ? 0 : 255
  const amount = Math.abs(factor)
  return triplet.map((channel) => Math.round(channel + (target - channel) * amount))
}

export function parseTriplet(value, fallback = [0, 0, 0]) {
  const parts = String(value || '').trim().split(/\s+/).map(Number)
  return parts.length >= 3 && parts.every(Number.isFinite) ? parts.slice(0, 3) : fallback
}

/** Greedy word wrap that also splits words wider than the line and ellipsizes overflow. */
export function wrapText(measure, text, maxWidth, maxLines = Infinity) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (let word of words) {
    while (measure(word) > maxWidth && word.length > 1) {
      let cut = word.length - 1
      while (cut > 1 && measure(word.slice(0, cut)) > maxWidth) cut -= 1
      if (line) {
        lines.push(line)
        line = ''
      }
      lines.push(word.slice(0, cut))
      word = word.slice(cut)
    }
    const candidate = line ? `${line} ${word}` : word
    if (measure(candidate) <= maxWidth) {
      line = candidate
    } else {
      if (line) lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    let last = `${kept[maxLines - 1]}…`
    while (measure(last) > maxWidth && last.length > 2) last = `${last.slice(0, -2)}…`
    kept[maxLines - 1] = last
    return kept
  }
  return lines
}

export function shareFileName(year, template, format) {
  return `moodila-wrapped-${year}-${template}-${format}.png`
}

export function availableTemplates(data) {
  return SHARE_TEMPLATES.filter((id) => {
    if (id === 'book') return Boolean(data?.book)
    if (id === 'receipt') return Boolean(data?.receipt?.length)
    return true
  })
}

/**
 * Everything a card needs, already localized. When `privacy` is on, tags (including the
 * tag-based book title and the per-month tag column) are dropped from the model.
 */
export function buildShareModel({ data, t, language, privacy = false }) {
  const numbers = data.numbers || {}
  const key = archetypeKey(data.archetype)
  const archetype = data.archetype
    ? {
        key,
        name: resolveTemplate(data.archetype, t, language),
        role: resolveTemplate(data.archetype.role, t, language),
        description: t(`wrapped.archetypeDesc.${key}`, ''),
      }
    : null

  let book = null
  if (data.book) {
    let titleTemplate = data.book
    if (privacy && String(data.book.template_key).endsWith('.tag')) {
      const { tag: _tag, ...params } = data.book.params || {}
      titleTemplate = { template_key: 'wrapped.book.title.mood', params }
    }
    book = {
      title: resolveTemplate(titleTemplate, t, language),
      subtitle: resolveTemplate(data.book.subtitle, t, language),
      pages: data.book.pages,
      words: data.book.words,
      pagesText: unitText(t, language, 'pages', data.book.pages),
      wordsText: unitText(t, language, 'words', data.book.words),
    }
  }

  const months = (data.receipt || []).map((month) => ({
    month: month.month,
    label: monthName(month.month, language, 'short').toUpperCase(),
    days: month.entry_count,
    avg: month.avg_mood == null ? null : formatDecimal(month.avg_mood, language),
    mood: month.avg_mood == null ? null : clampMood(month.avg_mood),
    tag: privacy || !month.top_tag ? '' : getLocalizedTag(month.top_tag, t),
  }))

  return {
    year: data.year,
    privacy,
    title: t('wrapped.canvas.title', { year: data.year }),
    days: numbers.entry_count || 0,
    daysText: formatNumber(numbers.entry_count || 0, language),
    avgMood: formatDecimal(numbers.avg_mood || 0, language),
    streakText: data.streak ? unitText(t, language, 'days', data.streak.days) : '',
    archetype,
    tags: privacy
      ? []
      : (data.tags?.top || []).slice(0, 5).map((tag) => ({
          name: getLocalizedTag(tag.tag, t),
          count: tag.entry_count,
          countText: unitText(t, language, 'daysShort', tag.entry_count),
        })),
    distribution: (numbers.mood_distribution || []).filter(({ count }) => count > 0).map((item) => ({
      label: getMoodInfo(item.mood, t).label,
      mood: item.mood,
      percent: item.percentage,
      count: item.count,
    })),
    book,
    months,
    barcode: barcodeBars(data.receipt || []),
    labels: {
      tags: t('wrapped.canvas.tags'),
      mood: t('wrapped.canvas.moodSpread'),
      daysInDiary: t('wrapped.canvas.daysInDiary'),
      archetype: t('wrapped.canvas.archetype'),
      streak: t('wrapped.canvas.streak'),
      avg: t('wrapped.canvas.avgMood'),
      press: t('wrapped.canvas.press', { year: data.year }),
      edition: t('wrapped.canvas.edition', { pages: book?.pages || 0 }),
      receiptTitle: t('wrapped.canvas.receiptTitle'),
      receiptPeriod: t('wrapped.canvas.receiptPeriod', { year: data.year }),
      colMonth: t('wrapped.canvas.colMonth'),
      colDays: t('wrapped.canvas.colDays'),
      colAvg: t('wrapped.canvas.colAvg'),
      colTag: t('wrapped.canvas.colTag'),
      totalDays: t('wrapped.canvas.totalDays'),
      totalAvg: t('wrapped.canvas.totalAvg'),
      totalArchetype: t('wrapped.canvas.totalArchetype'),
      thanks: t('wrapped.canvas.thanks'),
      footerLeft: 'Moodila',
      footerRight: String(data.year),
    },
  }
}

/* ------------------------------------------------------------------ */
/* Theme palette                                                        */
/* ------------------------------------------------------------------ */

export function readThemePalette(root = document.documentElement) {
  const style = getComputedStyle(root)
  const color = (name, fallback) => parseTriplet(style.getPropertyValue(`--color-${name}`), fallback)
  const moods = {}
  const names = { 1: 'awful', 2: 'bad', 3: 'meh', 4: 'good', 5: 'rad' }
  for (const [value, name] of Object.entries(names)) {
    moods[value] = color(`mood-${name}`, [140, 92, 112])
  }
  return {
    background: color('background', [248, 247, 245]),
    surface: color('surface-container-lowest', [255, 255, 255]),
    surfaceLow: color('surface-container', [243, 241, 238]),
    onSurface: color('on-surface', [24, 24, 23]),
    onSurfaceVariant: color('on-surface-variant', [106, 102, 97]),
    outline: color('outline-variant', [216, 212, 207]),
    primary: color('primary', [140, 92, 112]),
    primaryContainer: color('primary-container', [242, 222, 231]),
    onPrimaryContainer: color('on-primary-container', [57, 31, 44]),
    tertiaryContainer: color('tertiary-container', [244, 235, 210]),
    onPrimary: color('on-primary', [255, 255, 255]),
    secondary: color('secondary', [97, 114, 122]),
    tertiary: color('tertiary', [138, 118, 66]),
    moods,
  }
}

/* ------------------------------------------------------------------ */
/* Canvas drawing                                                       */
/* ------------------------------------------------------------------ */

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function setFont(ctx, { style = '', weight = 500, size = 32, family = FONT.sans }) {
  ctx.font = `${style} ${weight} ${size}px ${family}`.trim()
}

function setSpacing(ctx, px) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`
}

function drawText(ctx, text, x, y, opts = {}) {
  const { color, align = 'left', baseline = 'alphabetic', spacing = 0 } = opts
  setFont(ctx, opts)
  setSpacing(ctx, spacing)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = baseline
  ctx.fillText(text, x, y)
  setSpacing(ctx, 0)
}

function drawLines(ctx, text, x, y, maxWidth, lineHeight, maxLines, opts) {
  setFont(ctx, opts)
  const lines = wrapText((s) => ctx.measureText(s).width, text, maxWidth, maxLines)
  lines.forEach((line, i) => drawText(ctx, line, x, y + i * lineHeight, opts))
  return y + lines.length * lineHeight
}

function paintBase(ctx, W, H, palette) {
  ctx.fillStyle = rgba(palette.background)
  ctx.fillRect(0, 0, W, H)
  const tint = ctx.createLinearGradient(0, 0, W, H)
  tint.addColorStop(0, rgba(palette.primaryContainer, 0.7))
  tint.addColorStop(0.54, rgba(palette.background, 0))
  tint.addColorStop(1, rgba(palette.tertiaryContainer, 0.45))
  ctx.fillStyle = tint
  ctx.fillRect(0, 0, W, H)
}

function drawFooter(ctx, W, H, model, palette) {
  const px = 88
  const y = H - 70
  const color = rgba(palette.onSurfaceVariant)
  ctx.save()
  ctx.strokeStyle = rgba(palette.outline, 0.7)
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(px, y - 38)
  ctx.lineTo(W - px, y - 38)
  ctx.stroke()
  ctx.restore()
  drawText(ctx, model.labels.footerLeft, px, y, { weight: 800, size: 32, color })
  drawText(ctx, model.labels.footerRight, W - px, y, { weight: 700, size: 22, color, align: 'right', spacing: 3 })
}

function moodBar(ctx, x, y, w, h, distribution, palette) {
  const total = distribution.reduce((sum, item) => sum + item.count, 0) || 1
  ctx.save()
  roundRectPath(ctx, x, y, w, h, h / 2)
  ctx.clip()
  let cursor = x
  const ordered = [...distribution].sort((a, b) => b.mood - a.mood)
  ordered.forEach((item) => {
    const width = (item.count / total) * w
    ctx.fillStyle = rgba(palette.moods[item.mood])
    ctx.fillRect(cursor, y, width + 1, h)
    cursor += width
  })
  ctx.restore()
}

/* ---------------------------- templates ---------------------------- */

function drawSummary(ctx, W, H, model, palette) {
  const stories = H > 1600
  const x = 88
  const width = W - 2 * x
  const ink = rgba(palette.onSurface)
  const muted = rgba(palette.onSurfaceVariant)
  const surface = rgba(palette.surface)
  const colors = { color: ink }
  const top = stories ? 270 : 155
  const rhythm = stories ? 130 : 54

  paintBase(ctx, W, H, palette)
  drawLines(ctx, model.title, x, top, width, 84, 2, { ...colors, weight: 800, size: 72 })

  const metricsY = top + (stories ? 240 : 155)
  roundRectPath(ctx, x, metricsY, width, 170, 38)
  ctx.fillStyle = surface
  ctx.fill()

  const metrics = [
    [model.labels.daysInDiary, model.daysText],
    [model.labels.avg, `${model.avgMood} / 5`],
    model.streakText && [model.labels.streak, model.streakText],
  ].filter(Boolean)
  const cell = (width - 64) / metrics.length
  metrics.forEach(([label, value], index) => {
    const left = x + 32 + index * cell
    drawLines(ctx, label, left, metricsY + 48, cell - 16, 26, 2, { weight: 600, size: 23, color: muted })
    drawLines(ctx, value, left, metricsY + 132, cell - 16, 48, 1, { ...colors, weight: 800, size: 44 })
  })

  let y = metricsY + 170 + rhythm
  if (model.distribution.length > 0) {
    drawText(ctx, model.labels.mood, x, y, { ...colors, weight: 700, size: 34 })
    moodBar(ctx, x, y + 26, width, 22, model.distribution, palette)
    const legend = [...model.distribution].sort((a, b) => b.mood - a.mood)
    legend.forEach(({ mood, label, percent }, index) => {
      const left = x + (index % 3) * (width / 3)
      const baseline = y + 91 + Math.floor(index / 3) * 34
      ctx.fillStyle = rgba(palette.moods[mood])
      ctx.beginPath()
      ctx.arc(left + 8, baseline - 8, 8, 0, Math.PI * 2)
      ctx.fill()
      drawLines(ctx, `${label} · ${Math.round(percent)}%`, left + 25, baseline, width / 3 - 35, 28, 1, { weight: 600, size: 23, color: muted })
    })
    y += 91 + (Math.ceil(legend.length / 3) - 1) * 34 + rhythm
  }

  const hasTags = model.tags.length > 0
  const columnWidth = hasTags && model.archetype ? (width - 52) / 2 : width
  if (hasTags) {
    drawText(ctx, model.labels.tags, x, y, { ...colors, weight: 700, size: 34 })
    model.tags.forEach((tag, index) => {
      const row = y + 56 + index * (stories ? 64 : 46)
      drawLines(ctx, tag.name, x, row, columnWidth - 126, 34, 1, { ...colors, weight: 600, size: 28 })
      drawText(ctx, tag.countText, x + columnWidth, row, { align: 'right', size: 23, color: muted })
    })
  }
  if (model.archetype) {
    const left = hasTags ? x + columnWidth + 52 : x
    drawText(ctx, model.labels.archetype, left, y, { ...colors, weight: 700, size: 34 })
    const end = drawLines(ctx, model.archetype.name, left, y + 57, columnWidth, 44, 2, { ...colors, weight: 800, size: 40 })
    if (model.archetype.role) {
      drawLines(ctx, model.archetype.role, left, end + 10, columnWidth, 32, 2, { weight: 600, size: 26, color: muted })
    }
  }

  drawFooter(ctx, W, H, model, palette)
}

function drawBook(ctx, W, H, model, palette) {
  const stories = H > 1600
  paintBase(ctx, W, H, palette)

  const bw = stories ? 680 : 620
  const bh = stories ? 900 : 800
  const x = (W - bw) / 2 - 12
  const y = stories ? 330 : 150
  const cover = palette.primaryContainer
  const coverInk = rgba(palette.onPrimaryContainer)
  const spine = 52

  // Page block to the right of the cover.
  ctx.fillStyle = rgba(shade(palette.surface, -0.03))
  roundRectPath(ctx, x + 14, y + 10, bw, bh - 4, 22)
  ctx.fill()
  ctx.strokeStyle = rgba(palette.outline, 0.9)
  ctx.lineWidth = 2
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath()
    ctx.moveTo(x + bw + 2 + i * 4, y + 22)
    ctx.lineTo(x + bw + 2 + i * 4, y + bh - 14)
    ctx.stroke()
  }

  ctx.save()
  ctx.shadowColor = 'rgba(24, 23, 23, 0.32)'
  ctx.shadowBlur = 70
  ctx.shadowOffsetY = 34
  ctx.fillStyle = rgba(cover)
  roundRectPath(ctx, x, y, bw, bh, 26)
  ctx.fill()
  ctx.restore()

  // Cloth spine.
  ctx.save()
  roundRectPath(ctx, x, y, bw, bh, 26)
  ctx.clip()
  const spineGrad = ctx.createLinearGradient(x, 0, x + spine, 0)
  spineGrad.addColorStop(0, 'rgba(0, 0, 0, 0.28)')
  spineGrad.addColorStop(0.7, 'rgba(0, 0, 0, 0.08)')
  spineGrad.addColorStop(1, 'rgba(255, 255, 255, 0.08)')
  ctx.fillStyle = spineGrad
  ctx.fillRect(x, y, spine, bh)
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(x + spine, y)
  ctx.lineTo(x + spine, y + bh)
  ctx.stroke()
  ctx.restore()

  const inner = x + spine + 44
  const innerW = bw - spine - 88
  drawText(ctx, model.labels.press.toUpperCase(), inner, y + 82, { weight: 700, size: 21, color: coverInk, spacing: 4 })
  ctx.strokeStyle = rgba(palette.onPrimaryContainer, 0.3)
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(inner, y + 108)
  ctx.lineTo(inner + innerW, y + 108)
  ctx.stroke()

  if (model.book) {
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.22)'
    ctx.shadowOffsetY = 2
    drawLines(ctx, model.book.title, inner, y + 200, innerW, stories ? 62 : 56, 5, {
      family: FONT.display, weight: 600, size: stories ? 54 : 48, color: coverInk,
    })
    ctx.restore()
  }

  drawText(ctx, model.labels.edition.toUpperCase(), inner, y + bh - 56, { weight: 700, size: 20, color: coverInk, spacing: 3 })

  // Bookmark ribbon.
  const rx = x + bw - 120
  ctx.fillStyle = rgba(palette.primary)
  ctx.beginPath()
  ctx.moveTo(rx, y + bh - 6)
  ctx.lineTo(rx + 40, y + bh - 6)
  ctx.lineTo(rx + 40, y + bh + 78)
  ctx.lineTo(rx + 20, y + bh + 58)
  ctx.lineTo(rx, y + bh + 78)
  ctx.closePath()
  ctx.fill()

  const captionY = y + bh + (stories ? 150 : 140)
  if (model.book) {
    drawText(ctx, `${model.book.pagesText} · ${model.book.wordsText}`, W / 2, captionY, {
      weight: 600, size: 34, color: rgba(palette.onSurface), align: 'center',
    })
    if (model.book.subtitle) {
      drawText(ctx, model.book.subtitle, W / 2, captionY + 52, { weight: 600, size: 26, color: rgba(palette.onSurfaceVariant), align: 'center' })
    }
  }
  drawFooter(ctx, W, H, model, palette)
}

function zigzag(ctx, x, y, w, depth, up) {
  const teeth = Math.round(Math.abs(w) / 26)
  const step = w / teeth
  for (let i = 0; i <= teeth; i += 1) {
    ctx.lineTo(x + i * step, y + (i % 2 === 0 ? 0 : up ? -depth : depth))
  }
}

function drawReceipt(ctx, W, H, model, palette) {
  const stories = H > 1600
  paintBase(ctx, W, H, palette)

  const paperW = 820
  const x = (W - paperW) / 2
  const rowH = stories ? 54 : 38
  const rows = model.months.length || 12
  const padding = 46
  const headH = stories ? 190 : 150
  const totalsH = rowH * 3 + 30
  const barcodeH = stories ? 150 : 110
  const thanksH = 64
  const paperH = padding + headH + rowH + rows * rowH + 24 + totalsH + barcodeH + thanksH + padding / 2
  const y = Math.max(96, (H - 150 - paperH) / 2 + 40)
  const mono = FONT.mono

  ctx.save()
  ctx.shadowColor = 'rgba(24, 23, 23, 0.22)'
  ctx.shadowBlur = 56
  ctx.shadowOffsetY = 28
  ctx.fillStyle = rgba(palette.surface)
  ctx.beginPath()
  ctx.moveTo(x, y)
  zigzag(ctx, x, y, paperW, 14, false)
  ctx.lineTo(x + paperW, y + paperH)
  zigzag(ctx, x + paperW, y + paperH, -paperW, 14, true)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  const left = x + padding
  const right = x + paperW - padding
  const mid = x + paperW / 2
  let cursor = y + padding + 36
  drawText(ctx, model.labels.receiptTitle, mid, cursor, { family: mono, weight: 700, size: 32, color: rgba(palette.onSurface), align: 'center', spacing: 4 })
  cursor += 44
  drawText(ctx, model.labels.receiptPeriod, mid, cursor, { family: mono, weight: 500, size: 22, color: rgba(palette.onSurfaceVariant), align: 'center', spacing: 1 })
  cursor += 26

  const dashed = (yy) => {
    ctx.save()
    ctx.strokeStyle = rgba(palette.outline, 1)
    ctx.lineWidth = 2
    ctx.setLineDash([10, 8])
    ctx.beginPath()
    ctx.moveTo(left, yy)
    ctx.lineTo(right, yy)
    ctx.stroke()
    ctx.restore()
  }
  dashed(cursor)
  cursor += rowH - 6

  const cols = { month: left + 28, days: left + 270, avg: left + 400, tag: left + 470 }
  const head = { family: mono, weight: 700, size: 19, color: rgba(palette.onSurfaceVariant), spacing: 1 }
  drawText(ctx, model.labels.colMonth, cols.month, cursor, head)
  drawText(ctx, model.labels.colDays, cols.days, cursor, { ...head, align: 'right' })
  drawText(ctx, model.labels.colAvg, cols.avg, cursor, { ...head, align: 'right' })
  if (!model.privacy) drawText(ctx, model.labels.colTag, cols.tag, cursor, head)

  model.months.forEach((month) => {
    cursor += rowH
    const color = month.mood ? rgba(palette.moods[month.mood]) : rgba(palette.outline)
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(left + 8, cursor - 8, 8, 0, Math.PI * 2)
    ctx.fill()
    const muted = month.days === 0
    const ink = muted ? rgba(palette.onSurfaceVariant, 0.55) : rgba(palette.onSurface)
    drawText(ctx, month.label, cols.month, cursor, { family: mono, weight: 600, size: 24, color: ink })
    drawText(ctx, muted ? '—' : String(month.days), cols.days, cursor, { family: mono, weight: 600, size: 24, color: ink, align: 'right' })
    drawText(ctx, month.avg && !muted ? month.avg : '—', cols.avg, cursor, { family: mono, weight: 600, size: 24, color: ink, align: 'right' })
    if (!model.privacy && month.tag) {
      setFont(ctx, { family: mono, weight: 500, size: 21 })
      const tag = wrapText((s) => ctx.measureText(s).width, month.tag, right - cols.tag, 1)[0] || ''
      drawText(ctx, tag, cols.tag, cursor, { family: mono, weight: 500, size: 21, color: rgba(palette.onSurfaceVariant) })
    }
  })

  cursor += 28
  dashed(cursor)
  const totals = [
    [model.labels.totalDays, model.daysText],
    [model.labels.totalAvg, model.avgMood],
    model.archetype ? [model.labels.totalArchetype, model.archetype.name.toUpperCase()] : null,
  ].filter(Boolean)
  totals.forEach(([label, value]) => {
    cursor += rowH
    drawText(ctx, label, left, cursor, { family: mono, weight: 700, size: 22, color: rgba(palette.onSurface), spacing: 1 })
    setFont(ctx, { family: mono, weight: 700, size: 22 })
    const shown = wrapText((s) => ctx.measureText(s).width, value, paperW - padding * 2 - 360, 1)[0] || ''
    drawText(ctx, shown, right, cursor, { family: mono, weight: 700, size: 22, color: rgba(palette.onSurface), align: 'right' })
  })

  // Mood barcode.
  cursor += 44
  const unit = 3.1
  const totalUnits = model.barcode.reduce((sum, bar) => sum + bar.width + 1, 0) || 1
  const scale = Math.min(unit, (right - left) / totalUnits)
  let bx = left + ((right - left) - totalUnits * scale) / 2
  model.barcode.forEach((bar) => {
    if (!bar.gap) {
      ctx.fillStyle = rgba(bar.mood ? palette.moods[bar.mood] : palette.onSurfaceVariant, bar.alpha)
      ctx.fillRect(bx, cursor, bar.width * scale, barcodeH - 40)
    }
    bx += (bar.width + 1) * scale
  })
  drawText(ctx, model.labels.thanks, mid, cursor + barcodeH - 4, { family: mono, weight: 700, size: 20, color: rgba(palette.onSurfaceVariant), align: 'center', spacing: 4 })

  drawFooter(ctx, W, H, model, palette)
}

const TEMPLATE_RENDERERS = { summary: drawSummary, book: drawBook, receipt: drawReceipt }

async function ensureFonts() {
  if (typeof document === 'undefined' || !document.fonts?.load) return
  try {
    await Promise.all([
      document.fonts.load('600 40px Newsreader'),
      document.fonts.load('800 40px "Plus Jakarta Sans"'),
      document.fonts.load('600 24px "Plus Jakarta Sans"'),
    ])
    await document.fonts.ready
  } catch {
    // Fall back to system fonts.
  }
}

export async function renderWrappedCard(canvas, { model, template = 'summary', format = 'stories', palette }) {
  const size = CANVAS_FORMATS[format] || CANVAS_FORMATS.stories
  await ensureFonts()
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  const render = TEMPLATE_RENDERERS[template] || drawSummary
  render(ctx, size.width, size.height, model, palette || readThemePalette())
  return canvas
}

export function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Canvas export failed'))), 'image/png')
  })
}
