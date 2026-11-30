import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getAvailableThemes,
  getFallbackTheme,
  getFamilyCounterpartTheme,
  resolveSeasonalThemeUpdate,
} from './themes.js'

test('New Year variants are seasonal and fall back in the same mode', () => {
  for (const mode of ['light', 'dark']) {
    const id = `new-year-${mode}`
    assert.equal(getAvailableThemes([]).some(t => t.id === id), false)
    assert.equal(getAvailableThemes(['new-year']).some(t => t.id === id), true)
    assert.equal(getFallbackTheme(id, []), mode)
    assert.equal(getFallbackTheme(id, ['new-year']), id)
    assert.equal(getFamilyCounterpartTheme(id), `new-year-${mode === 'dark' ? 'light' : 'dark'}`)
  }
})

test('Seasonal themes are ordered right after classic themes', () => {
  const withNewYear = getAvailableThemes(['new-year'])
  assert.deepEqual(
    withNewYear.slice(0, 4).map((t) => t.id),
    ['light', 'dark', 'new-year-light', 'new-year-dark']
  )

  const withHalloween = getAvailableThemes(['halloween'])
  assert.deepEqual(
    withHalloween.slice(0, 4).map((t) => t.id),
    ['light', 'dark', 'halloween-light', 'halloween-dark']
  )
})

test('resolveSeasonalThemeUpdate auto-applies once per season start and preserves user choice afterwards', () => {
  // 1. Season starts while user has ocean-dark -> auto-switches to new-year-dark
  const firstVisit = resolveSeasonalThemeUpdate('ocean-dark', ['new-year'], [])
  assert.equal(firstVisit.theme, 'new-year-dark')
  assert.deepEqual(firstVisit.appliedSeasons, ['new-year'])

  // 2. User manually switches to forest-dark; next visit must keep forest-dark
  const afterUserSwitch = resolveSeasonalThemeUpdate('forest-dark', ['new-year'], firstVisit.appliedSeasons)
  assert.equal(afterUserSwitch.theme, 'forest-dark')
  assert.deepEqual(afterUserSwitch.appliedSeasons, ['new-year'])

  // 3. Season ends while user still had new-year-light -> reverts to light and prunes appliedSeasons
  const seasonEnded = resolveSeasonalThemeUpdate('new-year-light', [], ['new-year'])
  assert.equal(seasonEnded.theme, 'light')
  assert.deepEqual(seasonEnded.appliedSeasons, [])

  // 4. Next year season starts again -> auto-applies again
  const nextYear = resolveSeasonalThemeUpdate('light', ['new-year'], seasonEnded.appliedSeasons)
  assert.equal(nextYear.theme, 'new-year-light')
  assert.deepEqual(nextYear.appliedSeasons, ['new-year'])
})
