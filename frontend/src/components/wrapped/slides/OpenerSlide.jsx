import { useEffect } from 'react'
import { haptics } from '../../../utils/haptics'
import { useWrappedText } from './shared'

export default function OpenerSlide({ data }) {
  const { ui, unit } = useWrappedText()

  useEffect(() => {
    const id = window.setTimeout(() => haptics.impact(), 500)
    return () => window.clearTimeout(id)
  }, [])

  const subtitle = data.gentle_tone
    ? ui('opener.subtitleGentle')
    : ui('opener.subtitle', { daysText: unit('days', data.numbers.entry_count) })
  const digits = String(data.year).split('')

  return (
    <div className="relative flex h-full flex-col items-center justify-center text-center">
      <div className="relative flex aspect-[3/4] max-h-full w-[min(66%,250px)] items-center justify-center">
        {[2, 1, 0].map((ring) => (
          <span
            key={ring}
            className="wrapped-portal wrapped-hi absolute rounded-full border border-current"
            style={{ inset: `${-ring * 14}px`, opacity: 0.6 - ring * 0.16, '--d': `${(2 - ring) * 90}ms` }}
            aria-hidden="true"
          />
        ))}
        <div className="relative z-10 flex flex-col items-center px-3">
          <p className="wrapped-rise text-overline uppercase tracking-[0.14em] opacity-75" style={{ '--d': '120ms' }}>
            {ui('opener.kicker')}
          </p>
          <p className="wrapped-num mt-2 flex text-[clamp(52px,16vw,72px)]" aria-label={String(data.year)}>
            {digits.map((digit, i) => (
              <span key={i} className="wrapped-line !inline-block">
                <span style={{ '--i': i, '--d': '180ms', display: 'inline-block' }}>{digit}</span>
              </span>
            ))}
          </p>
          <p
            className="wrapped-display wrapped-rise mt-3 text-[clamp(24px,7.4vw,32px)] font-medium italic leading-tight"
            style={{ '--d': '420ms' }}
          >
            {ui('opener.title')}
          </p>
          <p className="wrapped-rise mt-2 text-body-md opacity-75" style={{ '--d': '520ms' }}>
            {subtitle}
          </p>
        </div>
      </div>
    </div>
  )
}
