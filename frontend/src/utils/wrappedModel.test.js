import assert from 'node:assert/strict'
import test from 'node:test'
import { en } from '../i18n/en.js'
import { buildShareModel } from './wrappedCanvas.js'
import { buildSlides, wrappedGestureStep } from './wrappedModel.js'

test('a vertical swipe navigates only when it starts at the matching scroll boundary', () => {
  const swipe = { dx: 0, dy: -70, elapsed: 240, scrollTop: 100, maxScroll: 100 }
  assert.equal(wrappedGestureStep(swipe), 1)
  assert.equal(wrappedGestureStep({ ...swipe, scrollTop: 95 }), 0)
  assert.equal(wrappedGestureStep({ ...swipe, scrolled: true }), 0)
  assert.equal(wrappedGestureStep({ ...swipe, dy: 70 }), 0)
  assert.equal(wrappedGestureStep({ ...swipe, dy: 70, scrollTop: 0 }), -1)
})

test('short taps, held presses and fast swipes are distinct actions', () => {
  const tap = { dx: 0, dy: 0, elapsed: 100, tapPosition: 0.8 }
  assert.equal(wrappedGestureStep(tap), 1)
  assert.equal(wrappedGestureStep({ ...tap, tapPosition: 0.2 }), -1)
  assert.equal(wrappedGestureStep({ ...tap, elapsed: 260 }), 0)
  assert.equal(wrappedGestureStep({ ...tap, dx: 36 }), -1)
})

test('slide plans follow available data', () => {
  assert.deepEqual(buildSlides({ mode: 'insufficient_data' }), [])
  assert.deepEqual(
    buildSlides({ mode: 'mini', intro_day: {}, book: {} }).map(({ id }) => id),
    ['opener', 'intro', 'numbers', 'book', 'share'],
  )
  const slides = buildSlides({
    mode: 'full',
    gentle_tone: true,
    streak: { days: 5 },
    photo_memories: { available: true, items: [{ date: '2026-06-15', mood: 5, photo_url: '/p.jpg', tags: [] }] },
    social: { available: true },
    receipt: [{ month: 1 }],
  })
  assert.deepEqual(slides.map(({ id }) => id), ['opener', 'numbers', 'streak', 'photoMemories', 'social', 'receipt', 'share'])
})

test('every export template drops diary tags in private mode', () => {
  const t = (key, params = {}) => {
    const value = key.split('.').reduce((dictionary, part) => dictionary?.[part], en) ?? key
    return typeof value === 'string'
      ? Object.entries(params).reduce((text, [name, param]) => text.replaceAll(`{${name}}`, String(param)), value)
      : value
  }
  const tag = 'Synthetic personal tag'
  const data = {
    year: 2026,
    numbers: { entry_count: 16, avg_mood: 4 },
    tags: { top: [{ tag, entry_count: 8 }] },
    book: {
      template_key: 'wrapped.book.title.tag',
      params: { year: 2026, tag, mood: 4, days: 16 },
      pages: 16,
      words: 42,
    },
    receipt: [{ month: 1, entry_count: 16, top_tag: tag, avg_mood: 4 }],
  }
  const regular = buildShareModel({ data, t, language: 'en' })
  const privateCard = buildShareModel({ data, t, language: 'en', privacy: true })
  assert.ok(regular.book.title.includes(tag))
  assert.ok(privateCard.book.title)
  assert.equal(JSON.stringify(privateCard).includes(tag), false)
  assert.deepEqual(privateCard.tags, [])
  assert.equal(privateCard.months[0].tag, '')
})
