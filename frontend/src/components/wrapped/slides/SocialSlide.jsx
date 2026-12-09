import { useState } from 'react'
import ReactionIcon from '../../ReactionIcon'
import { formatNumber } from '../../../utils/wrappedModel'
import WrappedContours from '../WrappedContours'
import { SlideShell, useWrappedText } from './shared'

function Avatar({ friend }) {
  const [failed, setFailed] = useState(false)
  if (friend.avatar_url && !failed) {
    return (
      <img
        src={friend.avatar_url}
        alt=""
        width={80}
        height={80}
        className="size-full object-cover"
        onError={() => setFailed(true)}
      />
    )
  }

  const initials = (friend.display_name || friend.username || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return <span aria-hidden="true" className="wrapped-display text-headline-xl">{initials}</span>
}

function SupportRoles({ roles, ui, unit, showNames }) {
  if (!roles.length) return null

  return (
    <dl className="divide-y divide-current/[0.18] border-t border-current/[0.18]">
      {roles.map(({ key, friend }) => {
        const metrics = [
          friend.reactions > 0 && unit('reactions', friend.reactions),
          friend.comments > 0 && unit('comments', friend.comments),
        ].filter(Boolean).join(' · ')

        return (
          <div key={key} className="wrapped-support-role">
            <dt className="text-label-sm">{ui(`social.${key}`)}</dt>
            <dd className="min-w-0 [overflow-wrap:anywhere]">
              {showNames && (
                <p className="wrapped-display text-body-sm font-semibold">{friend.display_name || friend.username}</p>
              )}
              <p className="text-label-sm tabular-nums opacity-80">{metrics}</p>
            </dd>
          </div>
        )
      })}
    </dl>
  )
}

export default function SocialSlide({ data, slide }) {
  const { language, ui, unit } = useWrappedText()
  const social = data.social
  const roles = [
    { key: 'supporter', friend: social.top_supporter },
    { key: 'commenter', friend: social.top_commenter },
    { key: 'anchor', friend: social.steady_anchor },
    { key: 'recipient', friend: social.top_recipient },
  ].filter(({ friend }) => friend)

  if (!roles.length) return null

  const [lead, ...otherRoles] = roles
  const { friend } = lead
  const highlights = otherRoles.filter((role) => role.key !== 'commenter' || role.friend.id !== friend.id)
  const leadRoles = highlights.filter((role) => role.friend.id === friend.id)
  const otherHighlights = highlights.filter((role) => role.friend.id !== friend.id)
  const given = (social.given?.reactions || 0) + (social.given?.comments || 0)
  const received = (social.received?.reactions || 0) + (social.received?.comments || 0)

  return (
    <SlideShell slide={slide} overline={ui('social.overline')}>
      <div className="my-auto grid shrink-0 gap-3 pb-1">
        <section className="wrapped-support-portrait wrapped-rise">
          <WrappedContours className="-right-12 -top-14 w-64" />
          <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <h2 className="wrapped-display text-[clamp(22px,6.2vw,30px)] font-bold leading-[1.08]">
                {friend.display_name || friend.username}
              </h2>
              <p className="mt-1 text-label-sm opacity-80">@{friend.username}</p>
              <p className="mt-2 text-label-md">{ui(`social.${lead.key}`)}</p>
            </div>
            <div className="wrapped-support-avatar">
              <Avatar key={friend.avatar_url} friend={friend} />
            </div>
          </div>

          <div className="relative mt-3 border-t border-current/[0.18] py-2.5">
            <p className="text-body-sm font-semibold tabular-nums">
              {unit('reactions', friend.reactions)} · {unit('comments', friend.comments)}
            </p>
            {lead.key === 'supporter' && (
              <p className="mt-0.5 text-label-sm tabular-nums opacity-80">
                {ui('social.strength', { score: formatNumber(friend.reactions * 10 + friend.comments * 20, language) })}
              </p>
            )}
          </div>
          <SupportRoles roles={leadRoles} ui={ui} unit={unit} />
        </section>

        <SupportRoles roles={otherHighlights} ui={ui} unit={unit} showNames />

        <div className="wrapped-support-footer wrapped-rise" style={{ '--d': '160ms' }}>
          {social.signature_reaction && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label-md font-semibold">
              <ReactionIcon reaction={social.signature_reaction.reaction} className="text-[20px]" />
              <span>{ui('social.signature')}</span>
              <span className="tabular-nums opacity-80">{unit('times', social.signature_reaction.count)}</span>
            </p>
          )}
          <p className="text-label-sm tabular-nums text-on-surface-variant">
            {ui('social.balance', { given: formatNumber(given, language), received: formatNumber(received, language) })}
            {social.new_friends > 0 && ` · +${unit('friends', social.new_friends)}`}
          </p>
        </div>
      </div>
    </SlideShell>
  )
}
