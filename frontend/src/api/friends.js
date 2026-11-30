import { api } from './client'

export const searchUsers = (query) =>
  api(`/users/search?q=${encodeURIComponent(query)}`)

export const sendFriendRequest = (userId) =>
  api('/friends/request', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  })

export const acceptFriendRequest = (friendshipId) =>
  api('/friends/accept', {
    method: 'POST',
    body: JSON.stringify({ friendship_id: friendshipId }),
  })

export const declineFriendRequest = (friendshipId) =>
  api('/friends/decline', {
    method: 'POST',
    body: JSON.stringify({ friendship_id: friendshipId }),
  })

export const unfriendUser = (friendId) =>
  api(`/friends/${encodeURIComponent(friendId)}`, { method: 'DELETE' })

export const cancelFriendRequest = (userId) =>
  api('/friends/cancel', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  })

export const getFriends = () => api('/friends')
export const getPendingFriends = () => api('/friends/pending')

export const getFriendVisibilityDefaults = () => api('/friends/visibility-defaults')

export const setFriendVisibilityDefault = (friendId, hideByDefault) =>
  api(`/friends/${encodeURIComponent(friendId)}/visibility-default`, {
    method: 'PATCH',
    body: JSON.stringify({ hide_by_default: hideByDefault }),
  })

export const getFriendInvites = () => api('/friends/invites')

export const createFriendInvite = () =>
  api('/friends/invites', {
    method: 'POST',
  })

export const copyFriendInviteToken = (inviteId) =>
  api(`/friends/invites/${encodeURIComponent(inviteId)}/copy`, {
    method: 'POST',
  })

export const revokeFriendInvite = (inviteId) =>
  api(`/friends/invites/${encodeURIComponent(inviteId)}`, {
    method: 'DELETE',
  })

export const inspectFriendInvite = (token, options = {}) =>
  api('/friends/invites/inspect', {
    method: 'POST',
    body: JSON.stringify({ token }),
    ...options,
  })

export const redeemFriendInvite = (token, idempotencyKey) =>
  api('/friends/invites/use', {
    method: 'POST',
    body: JSON.stringify({
      token,
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
    }),
  })

export const buildFriendInviteUrl = (token) => {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/invite/${encodeURIComponent(token)}`
}



