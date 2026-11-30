const codeKeys = new Map([
  ['network', 'errors.connection'],
  ['comments_closed', 'support.closed'],
  ['image_too_large', 'addEntry.photoDimensionsTooLarge'],
  ['push_unsupported', 'errors.pushUnsupported'],
  ['push_permission', 'errors.pushPermission'],
  ['push_unavailable', 'errors.pushUnavailable'],
  ['invite_limit_reached', 'friends.inviteLimitReached'],
  ['invite_self', 'invite.selfTitle'],
  ['invite_unavailable', 'invite.unavailableTitle'],
  ['invite_expired', 'invite.expiredTitle'],
  ['invite_revoked', 'invite.revokedTitle'],
  ['invite_used', 'invite.usedTitle'],
  ['already_friends', 'invite.alreadyFriendsTitle'],
  ['request_already_sent', 'invite.requestAlreadySentTitle'],
  ['incoming_request_exists', 'invite.incomingRequestTitle'],
])

// Older API endpoints return a fixed error phrase instead of a code.
const apiMessageKeys = new Map([
  ['invalid email or password', 'errors.credentials'],
  ['email and password are required', 'errors.credentials'],
  ['email or username already exists', 'errors.accountExists'],
  ['valid email is required', 'errors.email'],
  ['email is required', 'errors.email'],
  ['username must be 2-32 letters, numbers, underscores, hyphens, or dots', 'errors.username'],
  ['display name must be 60 characters or fewer', 'errors.displayName'],
  ['password must be 8-72 characters', 'errors.passwordLength'],
  ['current password is incorrect', 'errors.currentPassword'],
  ['incorrect password', 'errors.currentPassword'],
  ['new password must be different from current password', 'errors.differentPassword'],
  ['invalid or expired password reset token', 'errors.resetLink'],
  ['invalid or expired account deletion token', 'errors.emailLink'],
  ['invalid or expired verification token', 'errors.emailLink'],
  ['invalid or expired upload url', 'errors.uploadExpired'],
  ['image must be 10 mb or smaller', 'errors.imageSize'],
  ['audio file must be 15 mb or smaller', 'errors.audioSize'],
  ['use a jpeg, png, webp, or gif image', 'errors.imageType'],
  ['unsupported audio format', 'errors.audioType'],
  ['email is already verified', 'errors.alreadyVerified'],
  ['invalid or missing csrf token', 'errors.reloadSession'],
])

const statusKeys = new Map([
  [400, 'errors.invalidData'],
  [401, 'errors.session'],
  [403, 'errors.forbidden'],
  [404, 'errors.missing'],
  [408, 'errors.timeout'],
  [409, 'errors.conflict'],
  [413, 'errors.fileSize'],
  [415, 'errors.fileType'],
  [422, 'errors.invalidData'],
  [429, 'errors.rateLimit'],
  [504, 'errors.timeout'],
])

export function errorMessage(error, t, fallbackKey = 'errors.generic') {
  const { code, status, message, name } = error ?? {}
  if (code === 'network' && globalThis.navigator?.onLine === false) return t('errors.offline')
  const key = codeKeys.get(code)
    ?? (status >= 400 && status < 500 && typeof message === 'string' ? apiMessageKeys.get(message.toLowerCase()) : undefined)
    ?? statusKeys.get(status)
    ?? (name === 'TimeoutError' ? 'errors.timeout' : undefined)
    ?? (status >= 500 ? 'errors.server' : fallbackKey)
  return t(key)
}

export function isCancelledRequest(error) {
  return error?.name === 'AbortError' || error?.name === 'CancelledError'
}
