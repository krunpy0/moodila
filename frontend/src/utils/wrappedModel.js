// Pure helpers for Moodila Wrapped: slide plan, localized copy, small formatters.
// No React, no DOM: everything here is covered by node tests.
import { formatPlural, getLocalizedTag, getMoodInfo } from './moods.js'
import { mulberry32 } from './wrappedTopo.js'

export const MONTH_IDS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
export const SEASON_ORDER = ['winter', 'spring', 'summer', 'autumn']
export const SEASON_ICONS = { winter: 'ac_unit', spring: 'eco', summer: 'wb_sunny', autumn: 'park' }
export const MOOD_VAR = {
  1: '--color-mood-awful',
  2: '--color-mood-bad',
  3: '--color-mood-meh',
  4: '--color-mood-good',
  5: '--color-mood-rad',
}
export const MOOD_CONTAINER_VAR = {
  1: '--color-mood-awful-container',
  2: '--color-mood-bad-container',
  3: '--color-mood-meh-container',
  4: '--color-mood-good-container',
  5: '--color-mood-rad-container',
}

export const clampMood = (value) => Math.min(5, Math.max(1, Math.round(Number(value) || 3)))
export const moodVar = (value) => `var(${MOOD_VAR[clampMood(value)]})`
export const moodTriplet = (value) => MOOD_VAR[clampMood(value)]

/* ------------------------------------------------------------------ */
/* Slide plan                                                           */
/* ------------------------------------------------------------------ */

// formula: a = Editorial Paper, b = Tinted Sanctuary, c = Editorial Inverse, d = Seasonal Strata
const DEFINITIONS = {
  opener: { formula: 'c', gentleFormula: 'b', duration: 4500 },
  intro: { formula: 'a', duration: 7000 },
  numbers: { formula: 'b', duration: 8000, analytic: true },
  streak: { formula: 'c', gentleFormula: 'a', duration: 7000, analytic: true },
  quiz: { formula: 'b', duration: 0 },
  evolution: { formula: 'd', duration: 9000, analytic: true },
  tags: { formula: 'a', duration: 8500, analytic: true },
  archetype: { formula: 'b', duration: 8500 },
  openness: { formula: 'd', duration: 7500 },
  social: { formula: 'c', gentleFormula: 'a', duration: 9000 },
  book: { formula: 'b', duration: 8500 },
  receipt: { formula: 'a', duration: 0 },
  timeMachine: { formula: 'c', gentleFormula: 'a', duration: 8000 },
  share: { formula: 'a', duration: 0 },
}

export const QUIZ_REVEAL_DURATION = 4500

const AVAILABILITY = {
  opener: () => true,
  intro: (d) => Boolean(d.intro_day),
  numbers: () => true,
  streak: (d) => Boolean(d.streak && d.streak.days > 0),
  quiz: (d) => Boolean(d.quiz?.available && d.quiz.options?.length >= 2),
  evolution: (d) => Boolean(d.evolution?.available && d.evolution.seasons?.length),
  tags: (d) => Boolean(d.tags?.top?.length),
  archetype: (d) => Boolean(d.archetype),
  openness: (d) => Boolean(d.openness_status),
  social: (d) => Boolean(d.social?.available),
  book: (d) => Boolean(d.book),
  receipt: (d) => Boolean(d.receipt?.length),
  timeMachine: (d) => Boolean(d.time_machine?.available && d.time_machine.previous && d.time_machine.current),
  share: () => true,
}

const ORDER = Object.keys(DEFINITIONS)

export function buildSlides(data) {
  if (!data || data.mode === 'insufficient_data') return []
  const gentle = Boolean(data.gentle_tone)
  const slides = []
  for (const id of ORDER) {
    if (!AVAILABILITY[id](data)) continue
    const def = DEFINITIONS[id]
    slides.push({
      id,
      chapter: slides.length,
      formula: gentle && def.gentleFormula ? def.gentleFormula : def.formula,
      duration: def.duration,
      autoAdvance: def.duration > 0,
      analytic: Boolean(def.analytic),
    })
  }
  return slides
}

export function slideIndexById(slides, id) {
  return slides.findIndex((slide) => slide.id === id)
}

/** Template that the "Share" pill should preselect for the slide the user is on. */
export function shareTemplateFor(slideId) {
  if (slideId === 'book') return 'book'
  if (slideId === 'receipt') return 'receipt'
  return 'summary'
}

export function dominantMood(data) {
  return clampMood(data?.numbers?.dominant_mood || data?.numbers?.avg_mood || 3)
}

/* ------------------------------------------------------------------ */
/* Localization helpers                                                 */
/* ------------------------------------------------------------------ */

export function localeOf(language) {
  return language === 'ru' ? 'ru-RU' : 'en-US'
}

export function formatNumber(value, language) {
  return new Intl.NumberFormat(localeOf(language)).format(Math.round(Number(value) || 0))
}

export function formatDecimal(value, language, digits = 1) {
  return Number(value || 0).toLocaleString(localeOf(language), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatSigned(value, language, digits = 1) {
  const number = Number(value || 0)
  const text = Math.abs(number).toLocaleString(localeOf(language), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return `${number > 0 ? '+' : number < 0 ? '−' : ''}${text}`
}

/** "3 days" / "3 дня" with a localized, grouped number. */
export function unitText(t, language, unit, amount) {
  const forms = t(`wrapped.units.${unit}`)
  if (!forms || typeof forms !== 'object') return String(amount)
  const raw = formatPlural(amount, forms, language)
  const plain = String(Math.abs(Math.round(amount || 0)))
  return raw.startsWith(plain) ? `${formatNumber(Math.abs(amount), language)}${raw.slice(plain.length)}` : raw
}

export function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : ''
}

export function monthName(monthIndexOrId, language, style = 'long') {
  const index = typeof monthIndexOrId === 'string' ? MONTH_IDS.indexOf(monthIndexOrId) : monthIndexOrId - 1
  if (index < 0 || index > 11) return ''
  const text = new Date(2024, index, 15).toLocaleDateString(localeOf(language), { month: style })
  return capitalize(text.replace(/\.$/, ''))
}

export function weekdayName(isoDay, language) {
  if (!isoDay) return ''
  // 2024-01-01 is a Monday.
  return capitalize(new Date(2024, 0, isoDay).toLocaleDateString(localeOf(language), { weekday: 'long' }))
}

export function formatLongDate(isoDate, language) {
  if (!isoDate) return ''
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString(localeOf(language), { day: 'numeric', month: 'long' })
}

export function formatShortDate(isoDate, language) {
  if (!isoDate) return ''
  return new Date(`${isoDate}T12:00:00`).toLocaleDateString(localeOf(language), { day: 'numeric', month: 'short' })
}

/** Resolves a server-side `{template_key, params}` pair to localized text. */
export function resolveTemplate(template, t, language) {
  if (!template?.template_key) return ''
  const params = { ...(template.params || {}) }
  if (params.tag) params.tag = getLocalizedTag(params.tag, t)
  if (typeof params.mood === 'number' && params.mood > 0) {
    params.mood = getMoodInfo(params.mood, t).label.toLowerCase()
  }
  if (typeof params.days === 'number') params.daysText = unitText(t, language, 'days', params.days)
  if (typeof params.words === 'number') params.wordsText = unitText(t, language, 'words', params.words)
  if (typeof params.audio_seconds === 'number') {
    params.audioText = unitText(t, language, 'minutes', Math.max(1, Math.round(params.audio_seconds / 60)))
  }
  if (typeof params.year === 'number') params.year = String(params.year)
  if (typeof params.visible_percent === 'number') params.visible_percent = Math.round(params.visible_percent)
  if (typeof params.hidden_percent === 'number') params.hidden_percent = Math.round(params.hidden_percent)
  const text = t(template.template_key, params)
  return typeof text === 'string' && text !== template.template_key ? text : ''
}

/** Quiz options are tags or English month ids, depending on the question. */
export function quizOptionLabel(quiz, option, t, language) {
  if (quiz?.template_key === 'wrapped.quiz.best_month') return monthName(option, language)
  return getLocalizedTag(option, t)
}

export function archetypeKey(archetype) {
  return String(archetype?.template_key || '').split('.').pop()
}

/* ------------------------------------------------------------------ */
/* Data helpers                                                         */
/* ------------------------------------------------------------------ */

export function compareCandidates(data) {
  return (data?.available_years || []).filter((year) => year < data.year).sort((a, b) => a - b)
}

export function streakDots(days, max = 21) {
  const count = Math.max(0, Math.min(max, days))
  return { count, more: Math.max(0, days - max) }
}

export function peakMonth(receipt = []) {
  let best = null
  for (const month of receipt) {
    if (!best || month.days > best.days) best = month
  }
  return best && best.days > 0 ? best : null
}

/** Deterministic mood barcode: every month contributes bars scaled by how much was written. */
export function barcodeBars(receipt = []) {
  const bars = []
  receipt.forEach((month, index) => {
    const random = mulberry32(month.month * 97 + 11)
    const count = month.days > 0 ? Math.min(8, 2 + Math.round(month.days / 4)) : 1
    for (let i = 0; i < count; i += 1) {
      bars.push({
        month: month.month,
        width: month.days > 0 ? 1 + Math.round(random() * 2) : 1,
        mood: month.avg_mood == null ? null : clampMood(month.avg_mood),
        alpha: month.days > 0 ? 0.55 + Math.min(0.45, month.days / 40) : 0.18,
      })
    }
    if (index < receipt.length - 1) bars.push({ month: month.month, width: 2, mood: null, alpha: 0, gap: true })
  })
  return bars
}

/** Words for the "return to yourself" sentence: relative change of entry count. */
export function entryChangePercent(timeMachine) {
  const previous = timeMachine?.previous?.entry_count || 0
  if (!previous) return 0
  return Math.round((100 * (timeMachine.entry_count_delta || 0)) / previous)
}

/** Seasons ordered winter→autumn, ready for the year curve. */
export function orderedSeasons(evolution) {
  const rank = (season) => SEASON_ORDER.indexOf(season.season)
  return [...(evolution?.seasons || [])].sort((a, b) => rank(a) - rank(b))
}

/** Maps a 1..5 average mood to a 0..1 vertical position (1 = top of chart). */
export function moodToUnit(avg) {
  return Math.min(1, Math.max(0, (Number(avg) - 1) / 4))
}

export function isInteractiveTarget(target) {
  if (!target || typeof target.closest !== 'function') return false
  return Boolean(target.closest('button, a, input, select, textarea, label, [data-interactive="true"]'))
}

export function wrappedGestureStep({ dx, dy, elapsed, tapPosition, scrollTop, maxScroll, scrolled }) {
  if (scrolled) return 0
  const vertical = Math.abs(dy) >= Math.abs(dx)
  const distance = vertical ? dy : dx
  if (Math.abs(distance) >= 56 || (elapsed < 180 && Math.abs(distance) >= 32)) {
    if (vertical && (distance > 0 ? scrollTop > 2 : scrollTop < maxScroll - 2)) return 0
    return distance < 0 ? 1 : -1
  }
  if (elapsed >= 180 || Math.hypot(dx, dy) > 12) return 0
  return tapPosition < 0.28 ? -1 : 1
}
