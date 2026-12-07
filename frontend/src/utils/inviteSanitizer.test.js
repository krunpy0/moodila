import assert from 'node:assert/strict'
import test from 'node:test'
import { scrubInviteTokens, scrubSentryBreadcrumb, scrubSentryEvent } from './inviteSanitizer.js'

test('scrubInviteTokens redacts path, query, and hash tokens', () => {
  const secret = 'AbCdEf1234567890_secretToken'
  assert.equal(
    scrubInviteTokens(`https://moodila.test/invite/${secret}?lang=ru`),
    'https://moodila.test/invite/[REDACTED]?lang=ru',
  )
  assert.equal(
    scrubInviteTokens(`https://moodila.test/invite?token=${secret}#foo`),
    'https://moodila.test/invite?token=[REDACTED]#foo',
  )
})

test('scrubSentryEvent and scrubSentryBreadcrumb strip invite tokens across fields', () => {
  const secret = 'SuperSecretInviteToken_XYZ_123'
  const event = scrubSentryEvent({
    transaction: `/invite/${secret}`,
    message: `Error on /invite/${secret}`,
    request: {
      url: `https://moodila.test/invite/${secret}`,
      query_string: `token=${secret}`,
      headers: { Referer: `https://moodila.test/invite/${secret}` },
      data: JSON.stringify({ token: secret }),
    },
    extra: { token: secret, path: `/invite/${secret}` },
    breadcrumbs: [
      scrubSentryBreadcrumb({
        category: 'navigation',
        data: { from: '/friends', to: `/invite/${secret}`, token: secret },
      }),
    ],
    exception: {
      values: [{ value: `Failed loading /invite/${secret}` }],
    },
  })

  const serialized = JSON.stringify(event)
  assert.equal(serialized.includes(secret), false)
})

test('diary search and tag filters are removed from telemetry URLs', () => {
  const url = '/entries/search?from=2026-01-01&q=private-journal-text&tag=my-private-tag'
  const event = scrubSentryEvent({ request: { url }, breadcrumbs: [{ data: { to: url } }] })
  assert.equal(event.request.url, '/entries/search?from=2026-01-01&q=[REDACTED]&tag=[REDACTED]')
  assert.equal(event.breadcrumbs[0].data.to, event.request.url)
})
