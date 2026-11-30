import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { inspectFriendInvite } from '../api/friends'
import { useRedeemFriendInviteMutation, useSessionQuery } from '../api/queries'
import AppLogo from '../components/AppLogo'
import ErrorNotice from '../components/ErrorNotice'
import SplashScreen from '../components/SplashScreen'
import { useLanguage } from '../context/LanguageContext'
import { haptics } from '../utils/haptics'

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `inv-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

const errorCodeToStatus = new Map([
  ['invite_self', 'self'],
  ['invite_unavailable', 'unavailable'],
  ['invite_expired', 'expired'],
  ['invite_revoked', 'revoked'],
  ['invite_used', 'used'],
  ['already_friends', 'already_friends'],
  ['request_already_sent', 'request_already_sent'],
  ['incoming_request_exists', 'incoming_request_exists'],
])

export default function Invite() {
  const { token: pathToken } = useParams()
  const [searchParams] = useSearchParams()
  const token = (pathToken || searchParams.get('token') || '').trim()
  const sessionQuery = useSessionQuery(true)
  const navigate = useNavigate()
  const { t, language, toggleLanguage } = useLanguage()

  if (sessionQuery.isLoading) {
    return <SplashScreen />
  }

  if (sessionQuery.error && sessionQuery.error.status !== 401) {
    return (
      <InviteShell language={language} toggleLanguage={toggleLanguage}>
        <ErrorNotice
          error={sessionQuery.error}
          onRetry={() => sessionQuery.refetch()}
          retrying={sessionQuery.isFetching}
        />
      </InviteShell>
    )
  }

  const userID = sessionQuery.data?.user_id
  const isAuthenticated = Boolean(userID && !sessionQuery.isError)

  if (!token) {
    return (
      <InviteShell language={language} toggleLanguage={toggleLanguage}>
        <StatusCard
          icon="link_off"
          title={t('invite.unavailableTitle')}
          description={t('invite.unavailableDesc')}
        >
          <Link
            to={isAuthenticated ? '/home' : '/login'}
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {isAuthenticated ? t('invite.goHome') : t('invite.signIn')}
          </Link>
        </StatusCard>
      </InviteShell>
    )
  }

  if (!isAuthenticated) {
    const safeToken = /^[A-Za-z0-9_-]{1,128}$/.test(token) ? token : ''
    const returnTo = safeToken ? `/invite/${safeToken}` : '/home'
    return (
      <InviteShell language={language} toggleLanguage={toggleLanguage}>
        <div className="space-y-lg text-center">
          <div className="flex justify-center">
            <AppLogo className="h-16 w-16 rounded-2xl shadow-card" />
          </div>
          <div className="space-y-xs">
            <h1 className="text-headline-md font-bold text-on-surface">
              {t('invite.guestTitle')}
            </h1>
            <p className="text-body-sm text-on-surface-variant">
              {t('invite.guestDesc')}
            </p>
          </div>
          <div className="space-y-sm pt-xs">
            <button
              type="button"
              onClick={() => navigate('/login', { state: { mode: 'login', returnTo } })}
              className="h-12 w-full rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle transition-opacity hover:opacity-95"
            >
              {t('invite.signIn')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/login', { state: { mode: 'register', returnTo } })}
              className="h-12 w-full rounded-full bg-surface-container-high text-label-lg font-semibold text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              {t('invite.signUp')}
            </button>
          </div>
        </div>
      </InviteShell>
    )
  }

  return (
    <InviteShell language={language} toggleLanguage={toggleLanguage}>
      <AuthenticatedInviteView key={`${userID}:${token}`} token={token} />
    </InviteShell>
  )
}

function InviteShell({ language, toggleLanguage, children }) {
  return (
    <main className="min-h-screen bg-background text-on-background px-container-margin pt-[max(2rem,calc(env(safe-area-inset-top,0px)+1rem))] pb-[max(2rem,calc(env(safe-area-inset-bottom,0px)+1rem))] flex flex-col items-center justify-center">
      <div className="w-full max-w-md space-y-md">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={language === 'ru' ? 'Switch to English' : 'Переключить на русский'}
            className="inline-flex items-center gap-1 rounded-full border border-outline-variant/30 bg-surface-container-lowest px-3 py-1.5 text-label-sm font-semibold text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              language
            </span>
            <span>{language.toUpperCase()}</span>
          </button>
        </div>
        <section className="rounded-xl lg:rounded-xxl border border-outline-variant/20 bg-surface-container-lowest p-lg shadow-modal">
          {children}
        </section>
      </div>
    </main>
  )
}

function AuthenticatedInviteView({ token }) {
  const { t } = useLanguage()
  const [inspectAttempt, setInspectAttempt] = useState(0)
  const [inspectState, setInspectState] = useState({
    loading: true,
    data: null,
    error: null,
  })
  const [idempotencyKey] = useState(createIdempotencyKey)
  const [requestSent, setRequestSent] = useState(false)
  const [redeemError, setRedeemError] = useState(null)
  const redeemMutation = useRedeemFriendInviteMutation()

  const loadInspection = useCallback((signal) => {
    setInspectState({ loading: true, data: null, error: null })
    inspectFriendInvite(token, signal ? { signal } : {})
      .then((data) => {
        if (!signal?.aborted) {
          setInspectState({ loading: false, data, error: null })
        }
      })
      .catch((err) => {
        if (signal?.aborted || err?.name === 'AbortError') return
        setInspectState({ loading: false, data: null, error: err })
      })
  }, [token])

  useEffect(() => {
    const controller = new AbortController()
    loadInspection(controller.signal)
    return () => controller.abort()
  }, [loadInspection, inspectAttempt])

  const handleSendRequest = () => {
    haptics.impact()
    setRedeemError(null)
    redeemMutation.mutate(
      { token, idempotencyKey },
      {
        onSuccess: () => {
          haptics.success()
          setRequestSent(true)
        },
        onError: (err) => {
          haptics.error()
          const mappedStatus = errorCodeToStatus.get(err?.code)
          if (mappedStatus) {
            setInspectState((prev) => ({
              loading: false,
              error: null,
              data: { ...(prev.data || {}), status: mappedStatus },
            }))
            return
          }
          setRedeemError(err)
        },
      },
    )
  }

  if (inspectState.loading) {
    return (
      <div className="flex flex-col items-center justify-center py-xl gap-md text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-body-sm text-on-surface-variant">{t('common.loading')}</p>
      </div>
    )
  }

  if (inspectState.error) {
    return (
      <div className="space-y-md">
        <ErrorNotice
          error={inspectState.error}
          onRetry={() => setInspectAttempt((n) => n + 1)}
          retrying={inspectState.loading}
        />
        <Link
          to="/home"
          className="flex h-12 w-full items-center justify-center rounded-full bg-surface-container-high text-label-lg font-semibold text-on-surface"
        >
          {t('invite.goHome')}
        </Link>
      </div>
    )
  }

  const inspection = inspectState.data || { status: 'unavailable' }
  const owner = inspection.owner

  if (requestSent) {
    return (
      <div className="space-y-lg text-center">
        {owner && <OwnerSummary owner={owner} />}
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
          <span className="material-symbols-outlined text-[28px]" aria-hidden="true">check_circle</span>
        </div>
        <div className="space-y-xs">
          <h1 className="text-headline-md font-bold text-on-surface">
            {t('invite.requestSentTitle')}
          </h1>
          <p className="text-body-sm text-on-surface-variant">
            {t('invite.requestSentDesc')}
          </p>
        </div>
        <div className="space-y-sm">
          <Link
            to="/friends"
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {t('invite.goToFriends')}
          </Link>
          <Link
            to="/home"
            className="flex h-12 w-full items-center justify-center rounded-full bg-surface-container-high text-label-lg font-semibold text-on-surface"
          >
            {t('invite.goHome')}
          </Link>
        </div>
      </div>
    )
  }

  switch (inspection.status) {
    case 'can_request':
      return (
        <div className="space-y-lg text-center">
          {owner && <OwnerSummary owner={owner} subtitle={t('invite.invitedBy')} />}
          <p className="text-body-sm text-on-surface-variant">
            {t('invite.sendRequestDesc')}
          </p>
          {redeemError && (
            <ErrorNotice
              error={redeemError}
              onRetry={handleSendRequest}
              retrying={redeemMutation.isPending}
            />
          )}
          <div className="space-y-sm">
            <button
              type="button"
              disabled={redeemMutation.isPending}
              onClick={handleSendRequest}
              className="h-12 w-full rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {redeemMutation.isPending ? t('invite.sendingRequest') : t('invite.sendRequestBtn')}
            </button>
            <Link
              to="/home"
              className="flex h-12 w-full items-center justify-center rounded-full bg-surface-container-high text-label-lg font-semibold text-on-surface"
            >
              {t('invite.goHome')}
            </Link>
          </div>
        </div>
      )

    case 'already_friends':
      return (
        <StatusCard
          icon="group"
          owner={owner}
          title={t('invite.alreadyFriendsTitle')}
          description={t('invite.alreadyFriendsDesc')}
        >
          {owner && (
            <Link
              to={`/profile/${owner.id}`}
              className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
            >
              {t('invite.openProfile')}
            </Link>
          )}
          <Link
            to="/friends"
            className="flex h-12 w-full items-center justify-center rounded-full bg-surface-container-high text-label-lg font-semibold text-on-surface"
          >
            {t('invite.goToFriends')}
          </Link>
        </StatusCard>
      )

    case 'request_already_sent':
      return (
        <StatusCard
          icon="schedule_send"
          owner={owner}
          title={t('invite.requestAlreadySentTitle')}
          description={t('invite.requestAlreadySentDesc')}
        >
          <Link
            to="/friends"
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {t('invite.goToFriends')}
          </Link>
        </StatusCard>
      )

    case 'incoming_request_exists':
      return (
        <StatusCard
          icon="person_add"
          owner={owner}
          title={t('invite.incomingRequestTitle')}
          description={t('invite.incomingRequestDesc')}
        >
          <Link
            to="/friends"
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {t('invite.openInFriends')}
          </Link>
        </StatusCard>
      )

    case 'self':
      return (
        <StatusCard
          icon="person"
          owner={owner}
          title={t('invite.selfTitle')}
          description={t('invite.selfDesc')}
        >
          <Link
            to="/friends"
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {t('invite.goToFriends')}
          </Link>
        </StatusCard>
      )

    case 'expired':
      return (
        <StatusCard
          icon="timer_off"
          title={t('invite.expiredTitle')}
          description={t('invite.expiredDesc')}
        >
          <Link
            to="/friends"
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {t('invite.goToFriends')}
          </Link>
          <Link
            to="/home"
            className="flex h-12 w-full items-center justify-center rounded-full bg-surface-container-high text-label-lg font-semibold text-on-surface"
          >
            {t('invite.goHome')}
          </Link>
        </StatusCard>
      )

    case 'revoked':
      return (
        <StatusCard
          icon="link_off"
          title={t('invite.revokedTitle')}
          description={t('invite.revokedDesc')}
        >
          <Link
            to="/friends"
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {t('invite.goToFriends')}
          </Link>
          <Link
            to="/home"
            className="flex h-12 w-full items-center justify-center rounded-full bg-surface-container-high text-label-lg font-semibold text-on-surface"
          >
            {t('invite.goHome')}
          </Link>
        </StatusCard>
      )

    case 'used':
      return (
        <StatusCard
          icon="check_circle"
          title={t('invite.usedTitle')}
          description={t('invite.usedDesc')}
        >
          <Link
            to="/friends"
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {t('invite.goToFriends')}
          </Link>
          <Link
            to="/home"
            className="flex h-12 w-full items-center justify-center rounded-full bg-surface-container-high text-label-lg font-semibold text-on-surface"
          >
            {t('invite.goHome')}
          </Link>
        </StatusCard>
      )

    default:
      return (
        <StatusCard
          icon="link_off"
          title={t('invite.unavailableTitle')}
          description={t('invite.unavailableDesc')}
        >
          <Link
            to="/home"
            className="flex h-12 w-full items-center justify-center rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-subtle"
          >
            {t('invite.goHome')}
          </Link>
        </StatusCard>
      )
  }
}

function OwnerSummary({ owner, subtitle }) {
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    setImgError(false)
  }, [owner?.avatar_url])

  const displayName = owner.display_name || owner.username
  const initials = (displayName || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <div className="flex flex-col items-center gap-sm">
      {owner.avatar_url && !imgError ? (
        <img
          src={owner.avatar_url}
          alt={displayName}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-20 w-20 rounded-full object-cover shadow-card"
        />
      ) : (
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-secondary-container text-headline-lg font-semibold text-secondary shadow-card">
          {initials}
        </span>
      )}
      <div>
        <h1 className="text-headline-md font-bold text-on-surface">{displayName}</h1>
        <p className="text-label-sm text-on-surface-variant">@{owner.username}</p>
        {subtitle && (
          <p className="mt-xs text-body-sm text-on-surface-variant">{subtitle}</p>
        )}
      </div>
    </div>
  )
}

function StatusCard({ icon, owner, title, description, children }) {
  return (
    <div className="space-y-lg text-center">
      {owner ? (
        <OwnerSummary owner={owner} />
      ) : (
        <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary-container/50 text-primary">
          <span className="material-symbols-outlined text-[30px]" aria-hidden="true">
            {icon}
          </span>
        </div>
      )}
      <div className="space-y-xs">
        <h2 className="text-headline-sm font-bold text-on-surface">{title}</h2>
        <p className="text-body-sm text-on-surface-variant">{description}</p>
      </div>
      <div className="space-y-sm">{children}</div>
    </div>
  )
}
