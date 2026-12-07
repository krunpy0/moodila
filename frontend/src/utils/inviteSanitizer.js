const INVITE_PATH_RE = /(\/invite\/)([^/?#\s]+)/gi
const QUERY_TOKEN_RE = /(^|[?&#])((?:token|invite_token)=)([^&\s#]+)/gi
const DIARY_FILTER_RE = /(^|[?&#])((?:q|tag)=)([^&\s#]+)/gi

export function scrubInviteTokens(value) {
  if (typeof value !== 'string' || value === '') return value
  return value
    .replace(INVITE_PATH_RE, '$1[REDACTED]')
    .replace(QUERY_TOKEN_RE, '$1$2[REDACTED]')
    .replace(DIARY_FILTER_RE, '$1$2[REDACTED]')
}

export function scrubUnknownInviteData(val) {
  if (typeof val === 'string') return scrubInviteTokens(val)
  if (Array.isArray(val)) return val.map(scrubUnknownInviteData)
  if (val && typeof val === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(val)) {
      const lower = k.toLowerCase()
      if (lower === 'token' || lower === 'invite_token') {
        out[k] = '[REDACTED]'
      } else {
        out[k] = scrubUnknownInviteData(v)
      }
    }
    return out
  }
  return val
}

export function scrubSentryBreadcrumb(breadcrumb) {
  if (!breadcrumb) return breadcrumb
  return {
    ...breadcrumb,
    message: scrubInviteTokens(breadcrumb.message),
    data: breadcrumb.data ? scrubUnknownInviteData(breadcrumb.data) : breadcrumb.data,
  }
}

export function scrubSentryEvent(event) {
  if (!event) return event
  if (event.transaction) event.transaction = scrubInviteTokens(event.transaction)
  if (event.message) event.message = scrubInviteTokens(event.message)
  if (event.request) {
    if (event.request.url) event.request.url = scrubInviteTokens(event.request.url)
    if (event.request.query_string) event.request.query_string = scrubInviteTokens(event.request.query_string)
    if (event.request.headers) event.request.headers = scrubUnknownInviteData(event.request.headers)
    if (typeof event.request.data === 'string' && event.request.data.includes('token')) {
      event.request.data = '[REDACTED]'
    } else if (event.request.data && typeof event.request.data === 'object') {
      event.request.data = scrubUnknownInviteData(event.request.data)
    }
  }
  if (event.tags) event.tags = scrubUnknownInviteData(event.tags)
  if (event.extra) event.extra = scrubUnknownInviteData(event.extra)
  if (event.contexts) event.contexts = scrubUnknownInviteData(event.contexts)
  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((b) => scrubSentryBreadcrumb(b))
  }
  if (Array.isArray(event.exception?.values)) {
    event.exception.values = event.exception.values.map((ex) => ({
      ...ex,
      value: scrubInviteTokens(ex?.value),
    }))
  }
  return event
}
