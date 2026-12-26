import test from 'node:test'
import assert from 'node:assert/strict'
import { collectSnow, depth, fullSnow, rollSnow } from './navSnow.js'

test('rolling consumes only available snow and leaves untouched edges', () => {
  const first = collectSnow(fullSnow, .3, .7, 360, 0, 0)
  assert.ok(first.size > 20)
  assert.equal(depth(first.track[0], 0), 1)
  assert.equal(depth(first.track[48], 0), 0)
  assert.equal(collectSnow(first.track, .5, .5, 360, 0, 500).size, 0)
  const partial = collectSnow(first.track, .5, .5, 360, 0, 4500)
  const restored = collectSnow(first.track, .5, .5, 360, 0, 36500)
  assert.ok(partial.size > 0 && partial.size < restored.size)
  assert.equal(restored.size, collectSnow(fullSnow, .5, .5, 360, 0, 0).size)
})

test('rolling pushes neighbouring snowballs separately and clears them past the edge', () => {
  const state = { track: fullSnow, balls: [{ id: 1, x: .2, size: 18 }, { id: 2, x: .5, size: 20 }] }
  const pushed = rollSnow(state, 1, .6, 360, 0)
  assert.equal(pushed.balls.length, 2)
  assert.ok(pushed.balls.find(ball => ball.id === 2).x > .6)
  assert.equal(rollSnow(pushed, 1, 1.1, 360, 100).balls.length, 0)
})
