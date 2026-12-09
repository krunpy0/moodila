import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getSession, verifyEmail, resendVerification } from './auth'
import { searchEntries, getEntrySearchTags, deleteEntry, getEntry, getEntriesByMonth, getEntrySummary, getEntrySaveCounts, getFriendEntriesByMonth, getStats, getTagStats, saveEntry, updateEntryVisibility } from './entries'
import { likeEntry, getFeed, getEntryReactions, getComments, addComment, deleteComment, editComment } from './feed'
import { acceptFriendRequest, cancelFriendRequest, copyFriendInviteToken, createFriendInvite, declineFriendRequest, getFriendInvites, getFriends, getPendingFriends, redeemFriendInvite, revokeFriendInvite, searchUsers, sendFriendRequest, unfriendUser, getFriendVisibilityDefaults, setFriendVisibilityDefault } from './friends'
import { getMyProfile, updateMyProfile, getFriendProfile, blockUser, unblockUser, getBlockedUsers, reportContent, getAdminReports, updateAdminReportStatus, deleteAdminReportedContent } from './users'
import { queryKeys } from './queryKeys'

import { fetchNotifications, fetchUnreadNotificationCount, markNotificationsAsRead, fetchNotificationSettings, updateNotificationSettings } from './notifications'
import {
  acknowledgeAnnouncement,
  archiveAdminAnnouncement,
  createAdminAnnouncement,
  deleteAdminAnnouncement,
  dismissAnnouncement,
  getActivePrompt,
  getAdminAnnouncements,
  getAdminAnnouncementStats,
  getAnnouncementsInbox,
  getUnreadAnnouncements,
  markAnnouncementRead,
  publishAdminAnnouncement,
  unpublishAdminAnnouncement,
  updateAdminAnnouncement,
} from './announcements'
import { getAppFeatures } from './features'
import { getWrapped } from './wrapped'

export { queryKeys }

export const STALE_TIMES = {
  REALTIME: 10_000,      // 10s: fast updates (admin announcements)
  DYNAMIC: 30_000,       // 30s: dynamic feeds, comments, search, pending lists
  STANDARD: 60_000,      // 1m: summaries, profiles, announcements
  STABLE: 2 * 60_000,    // 2m: specific journal entries & monthly entries
  STATIC: 5 * 60_000,    // 5m: auth session, full friends list
}

export const useAppFeaturesQuery = () =>
  useQuery({
    queryKey: queryKeys.features,
    queryFn: getAppFeatures,
    staleTime: STALE_TIMES.STATIC,
    retry: 1,
  })

export function useWrappedQuery(year, compareYear, enabled = true) {
  const { data: session } = useSessionQuery(true)
  const userId = session?.user_id
  return useQuery({
    queryKey: queryKeys.wrapped(userId, year, compareYear),
    queryFn: ({ signal }) => getWrapped(year, compareYear, signal),
    enabled: enabled && Boolean(userId),
    gcTime: 0,
    retry: false,
    meta: { suppressToast: true, ignore404: true },
  })
}

export const useSessionQuery = (enabled) =>
  useQuery({
    queryKey: queryKeys.session,
    meta: { suppressToast: true },
    queryFn: getSession,
    enabled,
    staleTime: STALE_TIMES.STANDARD,
    retry: false,
  })
export const useEntryQuery = (date, enabled = true) => useQuery({ queryKey: queryKeys.entry(date), queryFn: () => getEntry(date), enabled, staleTime: STALE_TIMES.STABLE, retry: false, meta: { ignore404: true, suppressToast: true } })
export const useEntriesQuery = (month, enabled = true) => useQuery({ queryKey: queryKeys.entries(month), meta: { suppressToast: true }, queryFn: () => getEntriesByMonth(month), enabled: Boolean(month) && enabled, staleTime: STALE_TIMES.STABLE })
export const useEntrySummaryQuery = (month) => useQuery({ queryKey: queryKeys.entrySummary(month), meta: { suppressToast: true }, queryFn: () => getEntrySummary(month), staleTime: STALE_TIMES.STANDARD })
export const useTagStatsQuery = (tag, from, to, enabled) => useQuery({
  queryKey: queryKeys.tagStats(tag, from, to),
  queryFn: ({ signal }) => getTagStats(tag, from, to, signal),
  enabled,
  staleTime: STALE_TIMES.STANDARD,
  meta: { suppressToast: true, privateFilters: true },
})
export function useStatsQuery(period = 'month') {
  const summary = useQuery({ queryKey: queryKeys.stats('summary'), meta: { suppressToast: true }, queryFn: () => getStats('month', 'summary'), staleTime: STALE_TIMES.STANDARD })
  const series = useQuery({ queryKey: queryKeys.stats(period), meta: { suppressToast: true }, queryFn: () => getStats(period, 'series'), staleTime: STALE_TIMES.STANDARD })
  return {
    ...series,
    data: summary.data && series.data ? { ...summary.data, period, mood_series: series.data.mood_series } : undefined,
    isLoading: summary.isLoading || series.isLoading,
    isError: summary.isError || series.isError,
    error: summary.error || series.error,
    refetch: () => Promise.all([summary.refetch(), series.refetch()]),
  }
}
export const useFriendEntriesQuery = (friendId, month, enabled = true) =>
  useQuery({
    queryKey: queryKeys.friendEntries(friendId, month),
    meta: { suppressToast: true },
    queryFn: () => getFriendEntriesByMonth(friendId, month),
    enabled: Boolean(friendId) && Boolean(month) && enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
export const useFriendsQuery = () => useQuery({ queryKey: queryKeys.friends, meta: { suppressToast: true }, queryFn: getFriends, staleTime: STALE_TIMES.STATIC })
export const usePendingFriendsQuery = () => useQuery({ queryKey: queryKeys.pendingFriends, meta: { suppressToast: true }, queryFn: getPendingFriends, staleTime: STALE_TIMES.DYNAMIC })
export const useFriendInvitesQuery = () => useQuery({ queryKey: queryKeys.friendInvites, meta: { suppressToast: true }, queryFn: getFriendInvites, staleTime: STALE_TIMES.DYNAMIC })
export const useFriendVisibilityDefaultsQuery = (enabled = true) =>
  useQuery({ queryKey: queryKeys.friendVisibilityDefaults, queryFn: getFriendVisibilityDefaults, enabled, staleTime: STALE_TIMES.DYNAMIC })

export const useFeedQuery = (includeSelf = false) => useQuery({ queryKey: queryKeys.feed(includeSelf), meta: { suppressToast: true }, queryFn: () => getFeed({ includeSelf }), staleTime: STALE_TIMES.DYNAMIC })
export const useInfiniteFeedQuery = (limit = 10, includeSelf = false) =>
  useInfiniteQuery({
    queryKey: queryKeys.feed(includeSelf),
    meta: { suppressToast: true },
    queryFn: ({ pageParam }) => getFeed({ cursor: pageParam, limit, includeSelf }),
    initialPageParam: undefined,
    getNextPageParam: (lastPage) => lastPage.next_cursor || undefined,
    staleTime: STALE_TIMES.DYNAMIC,
  })
export const useCommentsQuery = (entryId, enabled = true) => useQuery({ queryKey: queryKeys.comments(entryId), queryFn: () => getComments(entryId), enabled: Boolean(entryId) && enabled, staleTime: STALE_TIMES.DYNAMIC, retry: false, meta: { ignore404: true, suppressToast: true } })
export const useEntryReactionsQuery = (entryId, enabled = true) => useQuery({ queryKey: queryKeys.reactions(entryId), queryFn: () => getEntryReactions(entryId), enabled: Boolean(entryId) && enabled, staleTime: STALE_TIMES.DYNAMIC, retry: false, meta: { ignore404: true, suppressToast: true } })
export const useProfileQuery = () => useQuery({ queryKey: queryKeys.profile, meta: { suppressToast: true }, queryFn: getMyProfile, staleTime: STALE_TIMES.STANDARD })
export const useFriendProfileQuery = (friendId, enabled = true) =>
  useQuery({
    queryKey: queryKeys.friendProfile(friendId),
    meta: { suppressToast: true },
    queryFn: () => getFriendProfile(friendId),
    enabled: Boolean(friendId) && enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
export const useUserSearchQuery = (query) =>
  useQuery({
    queryKey: ['users', 'search', query],
    queryFn: () => searchUsers(query),
    enabled: Array.from(query || '').length >= 2,
    staleTime: STALE_TIMES.DYNAMIC,
    retry: false,
    meta: { suppressToast: true },
  })

export const useNotificationsQuery = (enabled = true) => useQuery({ queryKey: queryKeys.notifications, meta: { suppressToast: true }, queryFn: () => fetchNotifications(), enabled, staleTime: STALE_TIMES.DYNAMIC })
export const useUnreadNotificationCountQuery = (enabled = true) => useQuery({ queryKey: queryKeys.unreadCount, queryFn: fetchUnreadNotificationCount, enabled, staleTime: STALE_TIMES.DYNAMIC })
export const useNotificationSettingsQuery = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.notificationSettings,
    meta: { suppressToast: true },
    queryFn: fetchNotificationSettings,
    enabled,
    staleTime: STALE_TIMES.STANDARD,
  })

export function useUpdateNotificationSettingsMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateNotificationSettings,
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.notificationSettings, data)
      queryClient.invalidateQueries({ queryKey: queryKeys.notificationSettings })
    },
  })
}

export function useSaveEntryMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (entry) => {
      const userId = queryClient.getQueryData(queryKeys.session)?.user_id
        || queryClient.getQueryData(queryKeys.profile)?.user?.id
        || null
      return saveEntry(entry, userId)
    },
    meta: { suppressToast: true },
    onSuccess: (entry) => {
      queryClient.invalidateQueries({ queryKey: ['stats'] })
      queryClient.invalidateQueries({ queryKey: ['entries', 'me'] })
      queryClient.invalidateQueries({ queryKey: ['entries', 'summary'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
      queryClient.invalidateQueries({ queryKey: ['feed'] })
      queryClient.setQueryData(queryKeys.entry(entry.date), entry)
    },
  })
}

export function useDeleteEntryMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteEntry,
    onSuccess: (_, target) => {
      queryClient.invalidateQueries({ queryKey: ['stats'] })
      queryClient.invalidateQueries({ queryKey: ['entries', 'me'] })
      queryClient.invalidateQueries({ queryKey: ['entries', 'summary'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
      queryClient.invalidateQueries({ queryKey: ['feed'] })

      const isDate = typeof target === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(target)
      if (isDate) {
        queryClient.removeQueries({ queryKey: queryKeys.entry(target) })
      } else if (target && typeof target === 'object' && target.date) {
        queryClient.removeQueries({ queryKey: queryKeys.entry(target.date) })
      } else {
        const targetId = typeof target === 'string' ? target : target?.id
        const queries = queryClient.getQueryCache().findAll({ queryKey: ['entries', 'me', 'date'] })
        let removed = false
        for (const query of queries) {
          if (query.state.data?.id === targetId) {
            queryClient.removeQueries({ queryKey: query.queryKey })
            removed = true
          }
        }
        if (!removed) {
          queryClient.invalidateQueries({ queryKey: ['entries', 'me', 'date'] })
        }
      }
    },
  })
}

export function useUpdateEntryVisibilityMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ entryId, isHidden }) => updateEntryVisibility(entryId, isHidden),
    onSuccess: (entry) => {
      queryClient.invalidateQueries({ queryKey: ['entries', 'me'] })
      queryClient.invalidateQueries({ queryKey: ['entries', 'summary'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
      queryClient.invalidateQueries({ queryKey: ['feed'] })
      queryClient.setQueryData(queryKeys.entry(entry.date), entry)
    },
  })
}

export function useLikeEntryMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ entryId, reaction }) => likeEntry(entryId, reaction),
    onMutate: async ({ entryId, reaction }) => {
      await queryClient.cancelQueries({ queryKey: ['feed'] })

      const previousFeedQueries = queryClient.getQueriesData({ queryKey: ['feed'] })

      queryClient.setQueriesData({ queryKey: ['feed'] }, (oldData) => {
        if (!oldData) return oldData

        const updateEntry = (entry) => {
          if (entry.id !== entryId) return entry

          const targetReac = reaction || '❤️'
          const existingMyReactions = entry.my_reactions || (entry.my_reaction ? [entry.my_reaction] : [])
          const hasTarget = existingMyReactions.includes(targetReac)

          let newMyReactions = []
          if (hasTarget) {
            newMyReactions = existingMyReactions.filter((r) => r !== targetReac)
          } else {
            newMyReactions = [...existingMyReactions, targetReac]
          }

          const existingReactions = entry.reactions || []
          let newReactions = existingReactions.map((r) => ({ ...r }))

          const rIdx = newReactions.findIndex((r) => r.reaction === targetReac)
          if (hasTarget) {
            if (rIdx !== -1) {
              newReactions[rIdx].count = Math.max(0, newReactions[rIdx].count - 1)
              newReactions[rIdx].reacted_by_me = false
              if (newReactions[rIdx].count === 0) {
                newReactions.splice(rIdx, 1)
              }
            }
          } else {
            if (rIdx !== -1) {
              newReactions[rIdx].count += 1
              newReactions[rIdx].reacted_by_me = true
            } else {
              newReactions.push({
                reaction: targetReac,
                count: 1,
                reacted_by_me: true,
              })
            }
          }

          newReactions.sort((a, b) => b.count - a.count)

          const newLikeCount = newReactions.reduce((sum, item) => sum + item.count, 0)
          const newLikedByMe = newMyReactions.length > 0
          const newMyReaction = newMyReactions[0] || ''

          return {
            ...entry,
            liked_by_me: newLikedByMe,
            my_reaction: newMyReaction,
            my_reactions: newMyReactions,
            reactions: newReactions,
            like_count: newLikeCount,
          }
        }

        if (oldData.pages) {
          return {
            ...oldData,
            pages: oldData.pages.map((page) => {
              const itemsKey = page.items ? 'items' : (page.entries ? 'entries' : null)
              if (!itemsKey) return page
              return {
                ...page,
                [itemsKey]: page[itemsKey].map(updateEntry),
              }
            }),
          }
        }

        if (Array.isArray(oldData)) {
          return oldData.map(updateEntry)
        }

        return oldData
      })

      return { previousFeedQueries }
    },
    onError: (err, newLike, context) => {
      if (context?.previousFeedQueries) {
        context.previousFeedQueries.forEach(([queryKey, data]) => {
          queryClient.setQueryData(queryKey, data)
        })
      }
    },
    onSettled: (_, __, { entryId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount })
      if (entryId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.reactions(entryId) })
      }
    },
  })
}

export function useAddCommentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: addComment,
    onSuccess: (comment) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.comments(comment.entry_id) })
      queryClient.setQueriesData({ queryKey: ['feed'] }, (old) => {
        if (!old?.pages) return old
        return { ...old, pages: old.pages.map((page) => {
          const key = page.items ? 'items' : (page.entries ? 'entries' : null)
          return key ? { ...page, [key]: page[key].map((entry) => entry.id === comment.entry_id ? { ...entry, comment_count: (entry.comment_count || 0) + 1 } : entry) } : page
        }) }
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount })
    },
  })
}

export function useEditCommentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: editComment,
    onSuccess: (result, { entryId, commentId }) => {
      queryClient.setQueryData(queryKeys.comments(entryId), (old) => old?.map((comment) =>
        comment.id === commentId ? { ...comment, text: result.text } : comment))
      queryClient.invalidateQueries({ queryKey: queryKeys.comments(entryId) })
    },
  })
}

export function useDeleteCommentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (variables) => {
      const commentId = typeof variables === 'object' ? variables.commentId : variables
      return deleteComment(commentId)
    },
    onSuccess: (_, variables) => {
      const entryId = typeof variables === 'object' ? variables.entryId : null
      if (entryId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.comments(entryId) })
        queryClient.setQueriesData({ queryKey: ['feed'] }, (old) => {
          if (!old?.pages) return old
          return { ...old, pages: old.pages.map((page) => {
            const key = page.items ? 'items' : (page.entries ? 'entries' : null)
            return key ? { ...page, [key]: page[key].map((entry) => entry.id === entryId ? { ...entry, comment_count: Math.max(0, (entry.comment_count || 0) - 1) } : entry) } : page
          }) }
        })
      } else {
        queryClient.invalidateQueries({ queryKey: ['feed', 'comments'] })
        queryClient.invalidateQueries({ queryKey: ['feed'] })
      }
    },
  })
}

function useFriendMutation(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn, onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.friends })
    queryClient.invalidateQueries({ queryKey: queryKeys.pendingFriends })
    queryClient.invalidateQueries({ queryKey: ['users', 'search'] })
    queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount })
  }})
}

export const useSendFriendRequestMutation = () => useFriendMutation(sendFriendRequest)
export const useAcceptFriendRequestMutation = () => useFriendMutation(acceptFriendRequest)
export const useDeclineFriendRequestMutation = () => useFriendMutation(declineFriendRequest)
export const useUnfriendMutation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: unfriendUser,
    onSuccess: (_data, friendId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.friends })
      queryClient.invalidateQueries({ queryKey: queryKeys.pendingFriends })
      queryClient.invalidateQueries({ queryKey: ['users', 'search'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount })
      queryClient.removeQueries({ queryKey: ['entries', 'friend', friendId] })
      queryClient.removeQueries({ queryKey: queryKeys.friendProfile(friendId) })
      queryClient.removeQueries({ queryKey: ['feed'] })
    },
  })
}
export const useCancelFriendRequestMutation = () => useFriendMutation(cancelFriendRequest)

export function useCreateFriendInviteMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createFriendInvite,
    meta: { suppressToast: true },
    onSuccess: (created) => {
      queryClient.setQueryData(queryKeys.friendInvites, (old) => {
        if (!Array.isArray(old)) return [created.invite]
        return [created.invite, ...old.filter((item) => item.id !== created.invite.id)]
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.friendInvites })
    },
    onError: (err) => {
      if (err?.code === 'invite_limit_reached') {
        queryClient.invalidateQueries({ queryKey: queryKeys.friendInvites })
      }
    },
  })
}

export function useCopyFriendInviteMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: copyFriendInviteToken,
    meta: { suppressToast: true },
    onError: (err) => {
      if (err?.status === 404 || err?.code === 'invite_unavailable') {
        queryClient.invalidateQueries({ queryKey: queryKeys.friendInvites })
      }
    },
  })
}

export function useRevokeFriendInviteMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: revokeFriendInvite,
    meta: { suppressToast: true },
    onSuccess: (_data, inviteId) => {
      queryClient.setQueryData(queryKeys.friendInvites, (old) =>
        Array.isArray(old) ? old.filter((item) => item.id !== inviteId) : old,
      )
      queryClient.invalidateQueries({ queryKey: queryKeys.friendInvites })
    },
    onError: (err) => {
      if (err?.status === 404 || err?.code === 'invite_unavailable') {
        queryClient.invalidateQueries({ queryKey: queryKeys.friendInvites })
      }
    },
  })
}

export function useRedeemFriendInviteMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ token, idempotencyKey }) => redeemFriendInvite(token, idempotencyKey),
    meta: { suppressToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.friends })
      queryClient.invalidateQueries({ queryKey: queryKeys.pendingFriends })
      queryClient.invalidateQueries({ queryKey: ['users', 'search'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount })
    },
  })
}

export function useSetFriendVisibilityDefaultMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ friendId, hideByDefault }) => setFriendVisibilityDefault(friendId, hideByDefault),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.friendVisibilityDefaults, (old) => {
        if (!old) return old
        return old.map((f) => (f.id === data.friend_id ? { ...f, hide_by_default: data.hide_by_default } : f))
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.friendVisibilityDefaults })
      queryClient.invalidateQueries({ queryKey: ['entries', 'summary'] })
      queryClient.invalidateQueries({ queryKey: ['feed'] })
    },
  })
}

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn: updateMyProfile, onSuccess: (user) => {
    queryClient.setQueryData(queryKeys.profile, (current) => current ? { ...current, user } : current)
    queryClient.invalidateQueries({ queryKey: queryKeys.profile })
  } })
}

export function useMarkNotificationsAsReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: markNotificationsAsRead,
    onMutate: async (payload) => {
      // If marking by notification IDs or marking all, optimistically update UI
      const isEntryIdsOnly = payload && !Array.isArray(payload) && payload.entry_ids && (!payload.ids || payload.ids.length === 0)
      if (isEntryIdsOnly) {
        // Do not guess unread count for scrolled feed items to prevent counter drift
        return {}
      }

      await queryClient.cancelQueries({ queryKey: queryKeys.notifications })
      await queryClient.cancelQueries({ queryKey: queryKeys.unreadCount })

      const prevNotifications = queryClient.getQueryData(queryKeys.notifications)
      const prevUnreadCount = queryClient.getQueryData(queryKeys.unreadCount)

      const ids = Array.isArray(payload) ? payload : (payload?.ids || [])

      queryClient.setQueryData(queryKeys.notifications, (old) => {
        if (!Array.isArray(old)) return old
        if (!ids || ids.length === 0) {
          return old.map((n) => ({ ...n, is_read: true }))
        }
        const idSet = new Set(ids)
        return old.map((n) => (idSet.has(n.id) ? { ...n, is_read: true } : n))
      })

      if (!ids || ids.length === 0) {
        queryClient.setQueryData(queryKeys.unreadCount, (old) => old ? { ...old, unread_count: 0 } : old)
      } else {
        queryClient.setQueryData(queryKeys.unreadCount, (old) => {
          if (!old) return old
          return {
            ...old,
            unread_count: Math.max(0, (old.unread_count || 0) - ids.length),
          }
        })
      }

      return { prevNotifications, prevUnreadCount }
    },
    onSuccess: (data, payload) => {
      if (!data) return
      const isEntryIdsOnly = payload && !Array.isArray(payload) && payload.entry_ids && (!payload.ids || payload.ids.length === 0)

      if (isEntryIdsOnly && data.marked_count > 0) {
        // Decrement exactly by the number of notifications the server marked as read
        queryClient.setQueryData(queryKeys.unreadCount, (old) => {
          if (!old) return old
          return {
            ...old,
            unread_count: Math.max(0, (old.unread_count || 0) - data.marked_count),
          }
        })

        if (Array.isArray(data.marked_ids) && data.marked_ids.length > 0) {
          const idSet = new Set(data.marked_ids)
          queryClient.setQueryData(queryKeys.notifications, (old) => {
            if (!Array.isArray(old)) return old
            return old.map((n) => (idSet.has(n.id) ? { ...n, is_read: true } : n))
          })
        }
      }
    },
    onError: (_err, _payload, context) => {
      if (context?.prevNotifications) {
        queryClient.setQueryData(queryKeys.notifications, context.prevNotifications)
      }
      if (context?.prevUnreadCount) {
        queryClient.setQueryData(queryKeys.unreadCount, context.prevUnreadCount)
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications })
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadCount })
    },
  })
}


export const useActivePromptQuery = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.activePrompt,
    queryFn: getActivePrompt,
    enabled,
    staleTime: STALE_TIMES.REALTIME,
  })

export const useAnnouncementsInboxQuery = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.announcementsInbox,
    meta: { suppressToast: true },
    queryFn: getAnnouncementsInbox,
    enabled,
    staleTime: STALE_TIMES.STANDARD,
  })

export const useUnreadAnnouncementsQuery = (enabled = true) =>
  useQuery({ queryKey: queryKeys.unreadAnnouncements, queryFn: getUnreadAnnouncements, enabled, staleTime: STALE_TIMES.STANDARD })

export const useAdminAnnouncementsQuery = (enabled = true) =>
  useQuery({ queryKey: queryKeys.adminAnnouncements, meta: { suppressToast: true }, queryFn: getAdminAnnouncements, enabled, staleTime: STALE_TIMES.REALTIME })

export const useAdminEntrySaveCountsQuery = () =>
  useQuery({ queryKey: queryKeys.adminEntrySaveCounts, meta: { suppressToast: true }, queryFn: getEntrySaveCounts, staleTime: STALE_TIMES.REALTIME })

export const useAdminAnnouncementStatsQuery = (id, enabled = true) =>
  useQuery({
    queryKey: queryKeys.announcementStats(id),
    meta: { suppressToast: true },
    queryFn: () => getAdminAnnouncementStats(id),
    enabled: Boolean(id) && enabled,
    staleTime: STALE_TIMES.REALTIME,
  })

export function useDismissAnnouncementMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: dismissAnnouncement,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.activePrompt })
      queryClient.invalidateQueries({ queryKey: queryKeys.announcementsInbox })
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadAnnouncements })
    },
  })
}

export function useAcknowledgeAnnouncementMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: acknowledgeAnnouncement,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.activePrompt })
      queryClient.invalidateQueries({ queryKey: queryKeys.announcementsInbox })
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadAnnouncements })
    },
  })
}

export function useMarkAnnouncementReadMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: markAnnouncementRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadAnnouncements })
      queryClient.invalidateQueries({ queryKey: queryKeys.announcementsInbox })
      queryClient.invalidateQueries({ queryKey: queryKeys.activePrompt })
    },
  })
}

export function useCreateAnnouncementMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createAdminAnnouncement,
    meta: { suppressToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAnnouncements })
    },
  })
}

export function useUpdateAnnouncementMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateAdminAnnouncement,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAnnouncements })
    },
  })
}

export function usePublishAnnouncementMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: publishAdminAnnouncement,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAnnouncements })
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadAnnouncements })
      queryClient.invalidateQueries({ queryKey: queryKeys.activePrompt })
      queryClient.invalidateQueries({ queryKey: queryKeys.announcementsInbox })
    },
  })
}

export function useUnpublishAnnouncementMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: unpublishAdminAnnouncement,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAnnouncements })
      queryClient.invalidateQueries({ queryKey: queryKeys.activePrompt })
      queryClient.invalidateQueries({ queryKey: queryKeys.announcementsInbox })
    },
  })
}

export function useArchiveAnnouncementMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: archiveAdminAnnouncement,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAnnouncements })
      queryClient.invalidateQueries({ queryKey: queryKeys.unreadAnnouncements })
      queryClient.invalidateQueries({ queryKey: queryKeys.activePrompt })
      queryClient.invalidateQueries({ queryKey: queryKeys.announcementsInbox })
    },
  })
}

export function useDeleteAnnouncementMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteAdminAnnouncement,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.adminAnnouncements })
      queryClient.invalidateQueries({ queryKey: queryKeys.activePrompt })
      queryClient.invalidateQueries({ queryKey: queryKeys.announcementsInbox })
    },
  })
}

export const useBlockedUsersQuery = (enabled = true) =>
  useQuery({
    queryKey: queryKeys.blockedUsers,
    meta: { suppressToast: true },
    queryFn: getBlockedUsers,
    enabled,
    staleTime: STALE_TIMES.DYNAMIC,
  })

export function useBlockUserMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: blockUser,
    onSuccess: (_data, userId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.blockedUsers })
      queryClient.invalidateQueries({ queryKey: queryKeys.friends })
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
      queryClient.removeQueries({ queryKey: ['entries', 'friend', userId] })
      queryClient.removeQueries({ queryKey: queryKeys.friendProfile(userId) })
      queryClient.resetQueries({ queryKey: ['feed'] })
    },
  })
}

export function useUnblockUserMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: unblockUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.blockedUsers })
    },
  })
}

export function useReportContentMutation() {
  return useMutation({
    mutationFn: reportContent,
  })
}

export function useVerifyEmailMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: verifyEmail,
    meta: { suppressToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.session })
      queryClient.invalidateQueries({ queryKey: queryKeys.profile })
    },
  })
}

export function useResendVerificationMutation() {
  return useMutation({
    mutationFn: resendVerification,
  })
}

export function useAdminReportsQuery(status, enabled = true) {
  return useQuery({
    queryKey: queryKeys.adminReports(status),
    queryFn: () => getAdminReports(status),
    meta: { suppressToast: true },
    enabled,
    staleTime: STALE_TIMES.DYNAMIC,
  })
}

export function useUpdateAdminReportStatusMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateAdminReportStatus,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] })
    },
  })
}

export function useDeleteAdminReportedContentMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteAdminReportedContent,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'reports'] })
      queryClient.invalidateQueries({ queryKey: ['feed'] })
    },
  })
}



export const useEntrySearchQuery = (filters) => useInfiniteQuery({
  queryKey: ['entries', 'me', 'search', filters],
  meta: { suppressToast: true, privateFilters: true },
  queryFn: ({ pageParam, signal }) => searchEntries(filters, pageParam, signal),
  initialPageParam: undefined,
  getNextPageParam: (page) => page.next_cursor || undefined,
  staleTime: STALE_TIMES.DYNAMIC,
})
export const useEntrySearchTagsQuery = () => useQuery({
  queryKey: ['entries', 'me', 'tags'],
  meta: { suppressToast: true },
  queryFn: getEntrySearchTags,
  staleTime: STALE_TIMES.DYNAMIC,
})
