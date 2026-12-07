import assert from 'node:assert/strict'
import test from 'node:test'
import { parseCalendarDate, statsPointLink, statsSearchLink, weeklyReflection } from './calendarStats.js'

test('calendar deep links use local dates across year and leap-day boundaries', () => {
  for (const value of ['2025-12-31', '2026-01-01', '2028-02-29']) {
    const date = parseCalendarDate(value)
    assert.deepEqual([date.getFullYear(), date.getMonth() + 1, date.getDate()], value.split('-').map(Number))
  }
  for (const value of ['0000-01-01', '2026-02-29', '2026-13-01', '2026-01-1', '2026-01-01Z']) {
    assert.equal(parseCalendarDate(value), null)
  }
  assert.equal(statsPointLink('2026-01-01'), '/calendar?date=2026-01-01')
  assert.equal(statsPointLink('2028-02'), '/entries/search?from=2028-02-01&to=2028-02-29')
  const url = new URL(statsSearchLink({ tag: 'Учёба & дела', mood: 2 }), 'https://example.test')
  assert.equal(url.searchParams.get('tag'), 'Учёба & дела')
  assert.equal(url.searchParams.get('mood'), '2')
})

test('reflection picks the biggest mood difference, then the newest pair', () => {
  const entries = [
    { date: '2025-12-30', mood: 1, tags: ['study'], is_hidden: true },
    { date: '2025-12-31', mood: 5, tags: ['study'] },
    { date: '2026-01-02', mood: 1, tags: ['study'] },
    { date: '2026-01-03', mood: 4, tags: ['study'] },
  ]
  const result = weeklyReflection(entries, false)
  assert.equal(result.key, 'pair')
  assert.equal(result.tag, 'study')
  assert.deepEqual(result.dates, ['2025-12-31', '2026-01-02'])
  assert.deepEqual(weeklyReflection([entries[0]], false), { key: 'single', dates: ['2025-12-30'] })
  assert.deepEqual(weeklyReflection([entries[0], entries[2]], false), { key: 'general', dates: ['2025-12-30', '2026-01-02'] })
  assert.deepEqual(weeklyReflection([], true), { key: 'empty', dates: [] })
  assert.equal(weeklyReflection([], false), null)
})
