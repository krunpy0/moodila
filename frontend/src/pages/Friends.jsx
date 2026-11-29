import ErrorNotice from '../components/ErrorNotice'
import { errorMessage } from '../utils/errorFeedback'
/* Hallmark · designed-as-app · design-system: DESIGN.md */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAcceptFriendRequestMutation, useCancelFriendRequestMutation, useDeclineFriendRequestMutation, useFriendsQuery, usePendingFriendsQuery, useProfileQuery, useSendFriendRequestMutation, useUnfriendMutation, useUserSearchQuery } from '../api/queries'
import AppLayout from '../components/AppLayout'
import HeaderBell from '../components/HeaderBell'
import { useNotifications } from '../components/Notifications'
import { FriendsSkeleton, FriendRowSkeleton } from '../components/skeleton/PageSkeletons'
import { useLanguage } from '../context/LanguageContext'
import { useDebounce } from '../hooks/useDebounce'
import { safeNavigateBack } from '../utils/navigation'
import { haptics } from '../utils/haptics'

export default function Friends() {
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const { t } = useLanguage()
  const { notify } = useNotifications()
  const debouncedQuery = useDebounce(query, 300)
  const searchTerm = debouncedQuery.trim().replace(/^@+/, '').trim()
  const friendsQuery = useFriendsQuery()
  const pendingQuery = usePendingFriendsQuery()
  const searchQuery = useUserSearchQuery(searchTerm)
  const sendRequest = useSendFriendRequestMutation()
  const acceptRequest = useAcceptFriendRequestMutation()
  const declineRequest = useDeclineFriendRequestMutation()
  const unfriend = useUnfriendMutation()
  const cancelRequest = useCancelFriendRequestMutation()
  const friends = friendsQuery.data || []
  const pending = pendingQuery.data || []
  const results = searchQuery.data || []
  const isLoading = friendsQuery.isLoading || pendingQuery.isLoading
  const error = friendsQuery.error || pendingQuery.error

  const handleSend = (userId) => {
    haptics.impact()
    sendRequest.mutate(userId, {
      onSuccess: () => haptics.success(),
      onError: (err) => {
        haptics.error()
        notify(errorMessage(err, t), 'error')
      },
    })
  }

  const handleCancel = (userId) => {
    haptics.warning()
    cancelRequest.mutate(userId, {
      onError: (err) => {
        haptics.error()
        notify(errorMessage(err, t), 'error')
      },
    })
  }

  const handleUnfriend = (userId) => {
    haptics.warning()
    unfriend.mutate(userId, {
      onError: (err) => {
        haptics.error()
        notify(errorMessage(err, t), 'error')
      },
    })
  }

  const handleDecline = (friendshipId) => {
    haptics.warning()
    declineRequest.mutate(friendshipId, {
      onError: (err) => {
        haptics.error()
        notify(errorMessage(err, t), 'error')
      },
    })
  }

  const handleAccept = (friendshipId) => {
    haptics.success()
    acceptRequest.mutate(friendshipId, {
      onError: (err) => {
        haptics.error()
        notify(errorMessage(err, t), 'error')
      },
    })
  }

  return (
    <AppLayout>
      <main className="mx-auto min-h-screen w-full max-w-md lg:max-w-6xl xl:max-w-7xl bg-background pb-32 lg:pb-12 text-on-background px-0 lg:px-6 py-0 lg:py-6">
        <header className="flex items-center justify-between px-container-margin py-md lg:px-0">
          <div className="flex items-center gap-sm">
            <button
              type="button"
              aria-label={t('common.back')}
              onClick={() => safeNavigateBack(navigate, '/home')}
              className="flex h-10 w-10 items-center justify-center rounded-full text-primary hover:bg-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <h1 className="text-headline-lg font-headline-lg text-on-surface">
              {t('friends.title')}
            </h1>
          </div>
          <div className="lg:hidden">
            <HeaderBell />
          </div>
        </header>

        <div className="space-y-lg px-container-margin pt-md lg:px-0 lg:grid lg:grid-cols-12 lg:gap-8 lg:space-y-0">
          {/* Left Column: Search & Pending Requests */}
          <div className="lg:col-span-6 space-y-lg">
            <label className="relative block">
              <span className="sr-only">{t('friends.searchPlaceholder')}</span>
              <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center">
                <span className="material-symbols-outlined text-[20px] text-outline">search</span>
              </span>
              <input
                type="search"
                value={query}
                maxLength={60}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('friends.searchPlaceholder')}
                aria-describedby="user-search-hint"
                className="w-full rounded-full border border-outline-variant/20 bg-surface-container-low py-4 pl-12 pr-4 text-body-md text-on-surface outline-none shadow-card placeholder:text-outline focus:ring-2 focus:ring-primary/20 focus:border-primary"
              />
            </label>
            <p id="user-search-hint" className="text-body-sm text-on-surface-variant">{t('friends.searchHint')}</p>

            {!isLoading && Array.from(searchTerm).length >= 2 && (
              <UserSection title={t('common.seeAll')}>
                {searchQuery.isError ? (
                  <ErrorNotice error={searchQuery.error} onRetry={() => searchQuery.refetch()} retrying={searchQuery.isFetching} />
                ) : searchQuery.isLoading ? (
                  Array.from({ length: 3 }, (_, i) => <FriendRowSkeleton key={i} />)
                ) : (
                  <>
                    {results.map((user) => (
                      <UserCard key={user.id} user={user}>
                        <SearchAction
                          user={user}
                          busy={sendRequest.isPending && sendRequest.variables === user.id}
                          onSend={() => handleSend(user.id)}
                          onCancel={() => handleCancel(user.id)}
                          onUnfriend={() => handleUnfriend(user.id)}
                          unfriendBusy={unfriend.isPending}
                          cancelBusy={cancelRequest.isPending}
                        />
                      </UserCard>
                    ))}
                    {results.length === 0 && <Empty text={t('friends.noFriends')} />}
                  </>
                )}
              </UserSection>
            )}

            {isLoading ? <FriendsSkeleton /> : (
              <UserSection title={t('friends.pendingRequests')} count={pending.length}>
                {pending.map((user) => (
                  <UserCard key={user.friendship_id} user={user}>
                    <div className="flex gap-xs">
                      <CircleButton
                        label={t('friends.decline')}
                        icon="close"
                        disabled={declineRequest.isPending}
                        onClick={() => handleDecline(user.friendship_id)}
                      />
                      <CircleButton
                        primary
                        label={t('friends.accept')}
                        icon="check"
                        disabled={acceptRequest.isPending}
                        onClick={() => handleAccept(user.friendship_id)}
                      />
                    </div>
                  </UserCard>
                ))}
                {pending.length === 0 && <Empty text={t('friends.noPending')} />}
              </UserSection>
            )}
          </div>

          {/* Right Column: My Friends */}
          <div className="lg:col-span-6 space-y-lg">
            {!isLoading && (
              <UserSection title={t('friends.myFriends')}>
                {friends.map((user) => (
                  <UserCard key={user.id} user={user}>
                    <CircleButton
                      label={t('friends.removeFriend')}
                      icon="person_remove"
                      disabled={unfriend.isPending}
                      onClick={() => handleUnfriend(user.id)}
                    />
                  </UserCard>
                ))}
                {friends.length === 0 && <Empty text={t('friends.noFriends')} />}
              </UserSection>
            )}
          </div>

          {error && (
            <div className="col-span-12">
              <ErrorNotice error={error} onRetry={() => (friendsQuery.error ? friendsQuery : pendingQuery).refetch()} retrying={friendsQuery.isFetching || pendingQuery.isFetching} />
            </div>
          )}
        </div>
      </main>
    </AppLayout>
  )
}

function UserSection({ title, count, children }) {
  const { t } = useLanguage()
  return (
    <section className="space-y-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-label-lg font-label-lg text-on-surface-variant">{title}</h2>
        {count > 0 && (
          <span className="text-label-sm font-label-sm text-primary">{t('common.seeAll')} ({count})</span>
        )}
      </div>
      <div className="space-y-sm">{children}</div>
    </section>
  )
}

function UserCard({ user, children }) {
  const profileQuery = useProfileQuery()
  const currentUserId = profileQuery.data?.user?.id
  const isFriend = user.status === 'accepted'
  const isSelf = currentUserId && user.id === currentUserId
  const profileLink = isSelf ? '/profile' : `/profile/${user.id}`
  const canViewProfile = isSelf || isFriend
  return (
    <div className="flex min-h-[112px] items-center justify-between gap-sm rounded-xl lg:rounded-xxl border border-outline-variant/20 bg-surface-container-lowest p-lg shadow-card">
      {canViewProfile ? (
        <Link to={profileLink} className="flex min-w-0 flex-1 items-center gap-md rounded-xl transition-opacity hover:opacity-80">
          <Avatar user={user} />
          <div className="min-w-0">
            <p className="truncate text-body-md font-semibold text-on-surface">
              {user.display_name || user.username}
            </p>
            <p className="truncate text-label-sm text-on-surface-variant">@{user.username}</p>
          </div>
        </Link>
      ) : (
        <div className="flex min-w-0 items-center gap-md">
          <Avatar user={user} />
          <div className="min-w-0">
            <p className="truncate text-body-md font-semibold text-on-surface">
              {user.display_name || user.username}
            </p>
            <p className="truncate text-label-sm text-on-surface-variant">@{user.username}</p>
          </div>
        </div>
      )}
      {children}
    </div>
  )
}

function Avatar({ user }) {
  if (user.avatar_url) {
    return (
      <img
        src={user.avatar_url}
        alt=""
        className="h-14 w-14 shrink-0 rounded-full object-cover"
      />
    )
  }
  const initials = (user.display_name || user.username)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  return (
    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-secondary-container text-headline-lg-mobile font-semibold text-secondary">
      {initials}
    </span>
  )
}

function SearchAction({ user, busy, onSend, onCancel, onUnfriend, unfriendBusy, cancelBusy }) {
  const { t } = useLanguage()
  if (user.status === 'accepted') {
    return (
      <CircleButton
        label={t('friends.removeFriend')}
        icon="person_remove"
        disabled={unfriendBusy}
        onClick={onUnfriend}
      />
    )
  }
  if (user.status === 'pending') {
    if (user.requester_is_me) {
      return (
        <CircleButton
          label={t('common.cancel')}
          icon="close"
          disabled={cancelBusy}
          onClick={onCancel}
        />
      )
    }
    return (
      <CircleButton
        label={t('friends.pendingRequests')}
        icon="mail"
        disabled
      />
    )
  }
  return (
    <CircleButton
      primary
      label={t('friends.sendRequest')}
      icon="person_add"
      disabled={busy}
      onClick={onSend}
    />
  )
}

function CircleButton({ label, icon, primary = false, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-opacity disabled:opacity-60 ${
        primary
          ? 'bg-primary text-on-primary'
          : 'bg-surface-container-highest text-on-surface-variant'
      }`}
      {...props}
    >
      <span className="material-symbols-outlined">{icon}</span>
    </button>
  )
}

function Empty({ text }) {
  return (
    <p className="rounded-xl bg-surface-container-low px-lg py-md text-center text-body-sm text-on-surface-variant border border-outline-variant/15">
      {text}
    </p>
  )
}
