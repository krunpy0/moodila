import ErrorNotice from '../components/ErrorNotice'
import { errorMessage } from '../utils/errorFeedback'
/* Hallmark · designed-as-app · design-system: DESIGN.md */
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { buildFriendInviteUrl } from '../api/friends'
import {
  useAcceptFriendRequestMutation,
  useCancelFriendRequestMutation,
  useCopyFriendInviteMutation,
  useCreateFriendInviteMutation,
  useDeclineFriendRequestMutation,
  useFriendInvitesQuery,
  useFriendsQuery,
  usePendingFriendsQuery,
  useProfileQuery,
  useRevokeFriendInviteMutation,
  useSendFriendRequestMutation,
  useUnfriendMutation,
  useUserSearchQuery,
} from '../api/queries'
import AppLayout from '../components/AppLayout'
import HeaderBell from '../components/HeaderBell'
import { useNotifications } from '../components/Notifications'
import { FriendsSkeleton, FriendRowSkeleton } from '../components/skeleton/PageSkeletons'
import { useLanguage } from '../context/LanguageContext'
import { useDebounce } from '../hooks/useDebounce'
import { useModalKeyboard } from '../hooks/useModalKeyboard'
import { safeNavigateBack } from '../utils/navigation'
import { haptics } from '../utils/haptics'

async function tryCopyToClipboard(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      document.body.removeChild(textarea)
      if (ok) return true
    } catch {
      return false
    }
  }
  return false
}

export default function Friends() {
  const [query, setQuery] = useState('')
  const [createdInviteModal, setCreatedInviteModal] = useState(null)
  const [limitModalOpen, setLimitModalOpen] = useState(false)
  const [limitRevokedOnce, setLimitRevokedOnce] = useState(false)
  const [manualCopyUrl, setManualCopyUrl] = useState('')
  const [copiedInviteId, setCopiedInviteId] = useState('')
  const navigate = useNavigate()
  const { t, dateLocale } = useLanguage()
  const { notify } = useNotifications()
  const debouncedQuery = useDebounce(query, 300)
  const searchTerm = debouncedQuery.trim().replace(/^@+/, '').trim()
  const friendsQuery = useFriendsQuery()
  const pendingQuery = usePendingFriendsQuery()
  const invitesQuery = useFriendInvitesQuery()
  const searchQuery = useUserSearchQuery(searchTerm)
  const sendRequest = useSendFriendRequestMutation()
  const acceptRequest = useAcceptFriendRequestMutation()
  const declineRequest = useDeclineFriendRequestMutation()
  const unfriend = useUnfriendMutation()
  const cancelRequest = useCancelFriendRequestMutation()
  const createInvite = useCreateFriendInviteMutation()
  const copyInvite = useCopyFriendInviteMutation()
  const revokeInvite = useRevokeFriendInviteMutation()
  const friends = friendsQuery.data || []
  const pending = pendingQuery.data || []
  const invites = invitesQuery.data || []
  const results = searchQuery.data || []
  const isLoading = friendsQuery.isLoading || pendingQuery.isLoading
  const error = friendsQuery.error || pendingQuery.error

  const formatInviteDate = (iso) => {
    if (!iso) return ''
    const date = new Date(iso)
    if (Number.isNaN(date.getTime())) return ''
    return date.toLocaleString(dateLocale, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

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

  const handleCreateInvite = async () => {
    haptics.impact()
    try {
      const created = await createInvite.mutateAsync()
      const url = buildFriendInviteUrl(created.token)
      const copied = await tryCopyToClipboard(url)
      haptics.success()
      setLimitModalOpen(false)
      setLimitRevokedOnce(false)
      setCreatedInviteModal({
        invite: created.invite,
        url,
        copied,
      })
      if (copied) {
        notify(t('friends.inviteCopiedToast'))
      }
    } catch (err) {
      haptics.error()
      if (err?.code === 'invite_limit_reached') {
        setLimitRevokedOnce(false)
        setLimitModalOpen(true)
        return
      }
      notify(errorMessage(err, t), 'error')
    }
  }

  const handleCopyExistingInvite = async (inviteId) => {
    haptics.selection()
    try {
      const data = await copyInvite.mutateAsync(inviteId)
      const url = buildFriendInviteUrl(data.token)
      const copied = await tryCopyToClipboard(url)
      if (copied) {
        haptics.success()
        setCopiedInviteId(inviteId)
        notify(t('friends.inviteCopiedToast'))
        window.setTimeout(() => {
          setCopiedInviteId((current) => (current === inviteId ? '' : current))
        }, 2500)
      } else {
        setManualCopyUrl(url)
      }
    } catch (err) {
      haptics.error()
      notify(errorMessage(err, t), 'error')
    }
  }

  const handleRevokeInvite = (inviteId, fromLimitModal = false) => {
    haptics.warning()
    revokeInvite.mutate(inviteId, {
      onSuccess: () => {
        notify(t('friends.inviteRevokedToast'))
        if (fromLimitModal) {
          setLimitRevokedOnce(true)
        }
      },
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
          {/* Left Column: Search, Invite Links & Pending Requests */}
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

            {/* Invite Links Section */}
            <section className="space-y-sm rounded-xl lg:rounded-xxl border border-outline-variant/20 bg-surface-container-lowest p-lg shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <div className="min-w-0">
                  <h2 className="text-label-lg font-label-lg text-on-surface">
                    {t('friends.inviteTitle')}
                  </h2>
                  <p className="text-body-sm text-on-surface-variant">
                    {t('friends.inviteSubtitle')}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={createInvite.isPending}
                  onClick={handleCreateInvite}
                  className="inline-flex min-h-11 shrink-0 items-center gap-xs rounded-full bg-primary px-md py-xs text-label-md font-semibold text-on-primary shadow-subtle transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add_link
                  </span>
                  <span>
                    {createInvite.isPending
                      ? t('friends.creatingInvite')
                      : t('friends.createInviteBtn')}
                  </span>
                </button>
              </div>

              {invitesQuery.isError ? (
                <ErrorNotice
                  error={invitesQuery.error}
                  onRetry={() => invitesQuery.refetch()}
                  retrying={invitesQuery.isFetching}
                />
              ) : invitesQuery.isLoading ? (
                <FriendRowSkeleton />
              ) : invites.length === 0 ? (
                <Empty text={t('friends.noInvites')} />
              ) : (
                <div className="space-y-xs pt-xs">
                  {invites.map((invite) => {
                    const isCopied = copiedInviteId === invite.id
                    const isCopying = copyInvite.isPending && copyInvite.variables === invite.id
                    const isRevoking = revokeInvite.isPending && revokeInvite.variables === invite.id
                    return (
                      <div
                        key={invite.id}
                        className="flex flex-col gap-sm rounded-xl border border-outline-variant/15 bg-surface-container-low px-md py-sm sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-body-sm font-medium text-on-surface">
                            {t('friends.inviteCreated', { date: formatInviteDate(invite.created_at) })}
                          </p>
                          <p className="text-label-sm text-on-surface-variant">
                            {t('friends.inviteExpires', { date: formatInviteDate(invite.expires_at) })}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-xs">
                          <button
                            type="button"
                            disabled={isCopying}
                            onClick={() => handleCopyExistingInvite(invite.id)}
                            className="inline-flex min-h-11 items-center gap-1 rounded-full bg-primary-container px-sm py-xs text-label-sm font-semibold text-on-primary-container transition-opacity hover:opacity-90 disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              {isCopied ? 'check' : 'content_copy'}
                            </span>
                            <span>
                              {isCopied ? t('friends.copiedInvite') : t('friends.copyInvite')}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={isRevoking}
                            onClick={() => handleRevokeInvite(invite.id, false)}
                            className="inline-flex min-h-11 items-center gap-1 rounded-full bg-surface-container-highest px-sm py-xs text-label-sm font-medium text-error transition-opacity hover:opacity-90 disabled:opacity-60"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              link_off
                            </span>
                            <span>{t('friends.revokeInvite')}</span>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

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

      <CreatedInviteModal
        key={createdInviteModal?.invite?.id || 'closed'}
        modalData={createdInviteModal}
        onClose={() => setCreatedInviteModal(null)}
        formatDate={formatInviteDate}
        onCopySuccess={() => notify(t('friends.inviteCopiedToast'))}
      />

      <InviteLimitModal
        isOpen={limitModalOpen}
        invites={invites}
        revokedOnce={limitRevokedOnce}
        isRevokingId={revokeInvite.isPending ? revokeInvite.variables : ''}
        isCreating={createInvite.isPending}
        formatDate={formatInviteDate}
        onRevoke={(id) => handleRevokeInvite(id, true)}
        onCreateNew={handleCreateInvite}
        onClose={() => {
          setLimitModalOpen(false)
          setLimitRevokedOnce(false)
        }}
      />

      <ManualCopyModal
        url={manualCopyUrl}
        onClose={() => setManualCopyUrl('')}
        onCopied={() => {
          notify(t('friends.inviteCopiedToast'))
          setManualCopyUrl('')
        }}
      />
    </AppLayout>
  )
}

function CreatedInviteModal({ modalData, onClose, formatDate, onCopySuccess }) {
  const { t } = useLanguage()
  const modalRef = useRef(null)
  const [copiedNow, setCopiedNow] = useState(false)

  useModalKeyboard(onClose, Boolean(modalData), modalRef)

  if (!modalData) return null

  const handleCopy = async () => {
    haptics.selection()
    const ok = await tryCopyToClipboard(modalData.url)
    if (ok) {
      haptics.success()
      setCopiedNow(true)
      onCopySuccess()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/56 p-container-margin backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="created-invite-modal-title"
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl lg:rounded-xxl bg-surface-container-lowest p-lg shadow-modal border border-outline-variant/30 space-y-md animate-scale-up"
      >
        <div className="flex items-start justify-between gap-sm">
          <div className="space-y-xs">
            <h2 id="created-invite-modal-title" className="text-headline-sm font-bold text-on-surface">
              {t('friends.inviteCreatedModalTitle')}
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              {t('friends.inviteCreatedModalDesc')}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <input
          type="text"
          readOnly
          value={modalData.url}
          aria-label={t('friends.inviteTitle')}
          onFocus={(e) => e.target.select()}
          className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-low px-md py-sm text-body-sm text-on-surface outline-none"
        />

        <div className="text-label-sm text-on-surface-variant">
          {t('friends.inviteExpires', { date: formatDate(modalData.invite?.expires_at) })}
        </div>

        <div className="flex gap-sm pt-xs">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 inline-flex min-h-11 items-center justify-center gap-xs rounded-full bg-primary px-md py-sm text-label-lg font-semibold text-on-primary shadow-subtle"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {copiedNow || modalData.copied ? 'check' : 'content_copy'}
            </span>
            <span>{copiedNow || modalData.copied ? t('friends.copiedInvite') : t('friends.copyInvite')}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-11 rounded-full bg-surface-container-high px-md py-sm text-label-lg font-semibold text-on-surface"
          >
            {t('common.done')}
          </button>
        </div>
      </div>
    </div>
  )
}

function InviteLimitModal({
  isOpen,
  invites,
  revokedOnce,
  isRevokingId,
  isCreating,
  formatDate,
  onRevoke,
  onCreateNew,
  onClose,
}) {
  const { t } = useLanguage()
  const modalRef = useRef(null)

  useModalKeyboard(onClose, isOpen, modalRef)

  if (!isOpen) return null

  const canCreateNow = revokedOnce || invites.length < 10

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/56 p-container-margin backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-limit-modal-title"
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-md flex-col rounded-xl lg:rounded-xxl bg-surface-container-lowest p-lg shadow-modal border border-outline-variant/30 space-y-md animate-scale-up"
      >
        <div className="flex items-start justify-between gap-sm">
          <div className="space-y-xs">
            <h2 id="invite-limit-modal-title" className="text-headline-sm font-bold text-on-surface">
              {t('friends.inviteLimitModalTitle')}
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              {t('friends.inviteLimitModalDesc')}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-xs pr-1">
          {invites.map((invite) => (
            <div
              key={invite.id}
              className="flex items-center justify-between gap-sm rounded-xl border border-outline-variant/15 bg-surface-container-low px-md py-sm"
            >
              <div className="min-w-0">
                <p className="text-body-sm font-medium text-on-surface">
                  {t('friends.inviteCreated', { date: formatDate(invite.created_at) })}
                </p>
                <p className="text-label-sm text-on-surface-variant">
                  {t('friends.inviteExpires', { date: formatDate(invite.expires_at) })}
                </p>
              </div>
              <button
                type="button"
                disabled={isRevokingId === invite.id}
                onClick={() => onRevoke(invite.id)}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-error-container px-sm py-xs text-label-sm font-semibold text-on-error-container disabled:opacity-60"
              >
                <span>{t('friends.revokeInvite')}</span>
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-sm pt-xs">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-11 rounded-full bg-surface-container-high px-md py-sm text-label-lg font-semibold text-on-surface"
          >
            {t('common.close')}
          </button>
          {canCreateNow && (
            <button
              type="button"
              disabled={isCreating}
              onClick={onCreateNew}
              className="flex-1 min-h-11 rounded-full bg-primary px-md py-sm text-label-lg font-semibold text-on-primary shadow-subtle disabled:opacity-60"
            >
              {isCreating ? t('friends.creatingInvite') : t('friends.inviteCreateAfterRevoke')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function ManualCopyModal({ url, onClose, onCopied }) {
  const { t } = useLanguage()
  const modalRef = useRef(null)

  useModalKeyboard(onClose, Boolean(url), modalRef)

  if (!url) return null

  const handleCopy = async () => {
    const ok = await tryCopyToClipboard(url)
    if (ok) {
      haptics.success()
      onCopied()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/56 p-container-margin backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-copy-modal-title"
    >
      <div
        ref={modalRef}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl lg:rounded-xxl bg-surface-container-lowest p-lg shadow-modal border border-outline-variant/30 space-y-md animate-scale-up"
      >
        <h2 id="manual-copy-modal-title" className="text-headline-sm font-bold text-on-surface">
          {t('friends.copyInvite')}
        </h2>
        <p className="text-body-sm text-on-surface-variant">
          {t('friends.inviteManualCopyHint')}
        </p>
        <input
          type="text"
          readOnly
          value={url}
          onFocus={(e) => e.target.select()}
          className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-low px-md py-sm text-body-sm text-on-surface outline-none"
        />
        <div className="flex gap-sm">
          <button
            type="button"
            onClick={handleCopy}
            className="flex-1 min-h-11 rounded-full bg-primary px-md py-sm text-label-lg font-semibold text-on-primary"
          >
            {t('friends.copyInvite')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-11 rounded-full bg-surface-container-high px-md py-sm text-label-lg font-semibold text-on-surface"
          >
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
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
