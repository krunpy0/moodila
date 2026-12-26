import test from 'node:test'
import assert from 'node:assert/strict'
import { collectSnow, depth, fullSnow } from './navSnow.js'

test('rolling consumes only available snow and leaves untouched edges', () => {
  const first = collectSnow(fullSnow, .3, .7, 360, 0, 0)
  assert.ok(first.size > 20)
  assert.equal(depth(first.track[0], 0), 1)
  assert.equal(depth(first.track[48], 0), 0)
  assert.equal(collectSnow(first.track, .5, .5, 360, 0, 500).size, 0)
  const partial = collectSnow(first.track, .5, .5, 360, 0, 4500)
  const restored = collectSnow(first.track, .5, .5, 360, 0, 7500)
  assert.ok(partial.size > 0 && partial.size < restored.size)
  assert.equal(restored.size, collectSnow(fullSnow, .5, .5, 360, 0, 0).size)
})
