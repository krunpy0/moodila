import { useRef, useState } from 'react'
import ReactionIcon from '../../ReactionIcon'
import { formatNumber } from '../../../utils/wrappedModel'
import { haptics } from '../../../utils/haptics'
import { SlideShell, useWrappedText } from './shared'

function Avatar({ friend, size = 76 }) {
  const initials = (friend.display_name || friend.username || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
  const [failed, setFailed] = useState(false)
  if (friend.avatar_url && !failed) {
    return (
      <img
        src={friend.avatar_url}
        alt=""
        width={size}
        height={size}
        className="rounded-full border-2 border-white/30 object-cover"
        style={{ width: size, height: size }}
        onError={() => setFailed(true)}
      />
    )
  }
  return (
    <span
      className="flex items-center justify-center rounded-full bg-primary-container font-semibold text-on-primary-container"
      style={{ width: size, height: size, fontSize: size / 2.8 }}
    >
      {initials}
    </span>
  )
}

function CardFace({ friend, kicker, received, language, ui, unit, showBoth, back }) {
  const power = friend.reactions * 10 + friend.comments * 20
  const share = received?.reactions ? Math.min(100, Math.max(8, Math.round((friend.reactions / received.reactions) * 100))) : 100
  return (
    <div className="flex h-full flex-col items-center justify-between rounded-[26px] p-5 text-center">
      <p className="text-overline uppercase tracking-[0.12em] opacity-80">✦ {kicker}</p>
      <div className="flex flex-col items-center gap-2">
        <Avatar friend={friend} />
        <p className="wrapped-display max-w-full break-words text-[clamp(18px,5.6vw,22px)] font-medium leading-tight">
          {friend.display_name || friend.username}
        </p>
        <p className="max-w-full truncate text-label-sm opacity-65">@{friend.username}</p>
      </div>
      <div className="w-full">
        <div className="h-px w-full bg-current opacity-20" />
        <p className="mt-3 text-label-lg font-semibold tabular-nums">
          {unit('reactions', friend.reactions)} · {unit('comments', friend.comments)}
        </p>
        {!back && showBoth !== false && (
          <>
            <p className="mt-1 text-label-sm opacity-70">
              {ui('social.strength')}: <span className="font-bold tabular-nums">{formatNumber(power, language)}</span>
            </p>
            <div className="mx-auto mt-2 h-1.5 w-4/5 overflow-hidden rounded-full" style={{ background: 'color-mix(in srgb, currentColor 18%, transparent)' }}>
              <div className="wrapped-grow-x h-full rounded-full wrapped-hi" style={{ width: `${share}%`, background: 'currentColor', '--d': '500ms' }} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default function SocialSlide({ data, slide }) {
  const { language, ui, unit } = useWrappedText()
  const social = data.social
  const front = social.top_supporter || social.top_commenter
  const back = social.top_supporter && social.top_commenter && social.top_supporter.id !== social.top_commenter.id ? social.top_commenter : null
  const [flipped, setFlipped] = useState(false)
  const cardRef = useRef(null)
  const given = (social.given?.reactions || 0) + (social.given?.comments || 0)
  const received = (social.received?.reactions || 0) + (social.received?.comments || 0)

  const onMove = (event) => {
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height
    el.style.setProperty('--ry', `${((x - 0.5) * 14).toFixed(2)}deg`)
    el.style.setProperty('--rx', `${((0.5 - y) * 14).toFixed(2)}deg`)
    el.style.setProperty('--glare-x', `${(x * 100).toFixed(0)}%`)
    el.style.setProperty('--glare-y', `${(y * 100).toFixed(0)}%`)
  }
  const onLeave = () => {
    const el = cardRef.current
    if (!el) return
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--rx', '0deg')
  }
  const toggle = () => {
    if (!back) return
    haptics.selection()
    setFlipped((value) => !value)
  }

  if (!front) return null

  return (
    <SlideShell slide={slide} overline={ui('social.overline')}>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2">
        <div className="wrapped-stamp-in aspect-[5/7] max-h-[400px] min-h-0 flex-1" style={{ '--d': '100ms' }}>
        <div
          ref={cardRef}
          className="wrapped-trading-card wrapped-card-scene relative h-full w-full rounded-[26px] shadow-modal"
          data-interactive="true"
          onPointerMove={onMove}
          onPointerLeave={onLeave}
          onPointerUp={onLeave}
        >
          <button
            type="button"
            data-interactive="true"
            onClick={toggle}
            aria-pressed={flipped}
            aria-disabled={!back}
            className={`wrapped-card-inner block text-left ${back ? 'cursor-pointer' : 'cursor-default'} rounded-[26px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
            data-flipped={flipped}
          >
            <span
              className="wrapped-card-face block rounded-[26px] border border-white/20"
              style={{ background: 'linear-gradient(155deg, rgb(var(--color-primary-container)), rgb(var(--color-surface-container-lowest)) 55%, rgb(var(--color-tertiary-container)))', color: 'rgb(var(--color-on-surface))' }}
            >
              <span className="absolute inset-2 rounded-[20px] border" style={{ borderColor: 'rgb(var(--color-primary) / 0.28)', color: 'rgb(var(--color-primary))' }} aria-hidden="true" />
              <CardFace friend={front} kicker={ui('social.supporter')} received={social.received} language={language} ui={ui} unit={unit} showBoth />
            </span>
            {back && (
              <span
                className="wrapped-card-face wrapped-card-face-back block rounded-[26px] border border-white/20"
                style={{ background: 'linear-gradient(155deg, rgb(var(--color-secondary-container)), rgb(var(--color-surface-container-lowest)) 60%, rgb(var(--color-primary-container)))', color: 'rgb(var(--color-on-surface))' }}
              >
                <CardFace friend={back} kicker={ui('social.commenter')} received={social.received} language={language} ui={ui} unit={unit} back />
              </span>
            )}
          </button>
        </div>
        </div>
        {back && (
          <p className="text-label-sm opacity-65" aria-hidden="true">
            ↻ {flipped ? ui('social.flipBack') : ui('social.flip')}
          </p>
        )}
      </div>

      <div className="wrapped-glass wrapped-rise rounded-lg p-3" style={{ '--d': '600ms' }}>
        {social.signature_reaction && (
          <p className="flex items-center gap-2 text-label-lg font-semibold">
            <span>{ui('social.signature')}:</span>
            <ReactionIcon reaction={social.signature_reaction.reaction} className="text-[20px]" />
            <span className="tabular-nums opacity-80">({unit('times', social.signature_reaction.count)})</span>
          </p>
        )}
        <p className="mt-0.5 text-label-sm opacity-75">
          {ui('social.balance', { given: formatNumber(given, language), received: formatNumber(received, language) })}
          {social.new_friends > 0 && ` · ${ui('social.newFriends', { count: social.new_friends, year: data.year })}`}
        </p>
      </div>
    </SlideShell>
  )
}
