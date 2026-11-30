import assert from 'node:assert/strict'
import test from 'node:test'
import { en } from '../i18n/en.js'
import { ru } from '../i18n/ru.js'
import { errorMessage, isCancelledRequest } from './errorFeedback.js'

const translator = (dictionary) => (key) => key.split('.').reduce((value, part) => value?.[part], dictionary)

test('connection failures, timeouts and rate limits give different next steps in both languages', () => {
  for (const dictionary of [en, ru]) {
    const t = translator(dictionary)
    assert.equal(errorMessage({ code: 'network' }, t), dictionary.errors.connection)
    assert.equal(errorMessage({ status: 504 }, t), dictionary.errors.timeout)
    assert.equal(errorMessage({ status: 429 }, t), dictionary.errors.rateLimit)
  }
})

test('specific API errors retain their meaning without displaying raw text', () => {
  const t = translator(ru)
  assert.equal(errorMessage({ status: 401, message: 'invalid email or password' }, t), ru.errors.credentials)
  assert.equal(errorMessage({ status: 401 }, t), ru.errors.session)
  assert.equal(errorMessage({ status: 403, code: 'comments_closed' }, t), ru.support.closed)
  assert.equal(errorMessage({ code: 'image_too_large' }, t), ru.addEntry.photoDimensionsTooLarge)
  assert.equal(errorMessage({ status: 500, message: 'internal database details' }, t), ru.errors.server)
  assert.equal(errorMessage(new Error('unexpected runtime details'), t), ru.errors.generic)
})

test('a cancelled request is distinct from a timeout', () => {
  assert.equal(isCancelledRequest(new DOMException('aborted', 'AbortError')), true)
  assert.equal(isCancelledRequest(new DOMException('timed out', 'TimeoutError')), false)
})

test('invite error codes map to localized messages in both languages', () => {
  for (const dictionary of [en, ru]) {
    const t = translator(dictionary)
    assert.equal(errorMessage({ status: 409, code: 'invite_limit_reached' }, t), dictionary.friends.inviteLimitReached)
    assert.equal(errorMessage({ status: 409, code: 'invite_used' }, t), dictionary.invite.usedTitle)
    assert.equal(errorMessage({ status: 410, code: 'invite_expired' }, t), dictionary.invite.expiredTitle)
    assert.equal(errorMessage({ status: 410, code: 'invite_revoked' }, t), dictionary.invite.revokedTitle)
    assert.equal(errorMessage({ status: 400, code: 'invite_self' }, t), dictionary.invite.selfTitle)
  }
})
