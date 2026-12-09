import useCountUp from '../useCountUp'
import { formatShortDate, monthName, streakDots } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

const WIDTH = 320
const HEIGHT = 36

export default function StreakSlide({ data, slide }) {
  const { language, ui, unit } = useWrappedText()
  const streak = data.streak
  const count = useCountUp(streak.days, { delay: 100 })
  const { count: dots, more } = streakDots(streak.days)
  const step = dots > 1 ? (WIDTH - 16) / (dots - 1) : 0
  const points = Array.from({ length: dots }, (_, i) => [8 + i * step, HEIGHT / 2])
  const month = streak.active_month

  return (
    <SlideShell slide={slide} overline={ui('streak.overline')}>
      <section className="wrapped-rise my-auto rounded-2xl bg-surface-container-lowest p-5 shadow-card">
        <h2 className="text-headline-xl">{ui('streak.lead')}</h2>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-display-xl tabular-nums" aria-label={String(streak.days)}>
            {count}
          </p>
          <p className="text-body-md text-on-surface-variant">
            {ui('streak.daysLabel')}
          </p>
        </div>

        <div className="mt-2">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-9 w-full overflow-visible" role="img" aria-label={unit('days', streak.days)}>
            {points.length > 1 && (
              <path
                d={`M${points[0][0]} ${points[0][1]}H${points[points.length - 1][0]}`}
                className="wrapped-path-draw wrapped-hi"
                pathLength="1"
                style={{ '--path-len': 1, '--d': '300ms' }}
                stroke="currentColor"
                strokeWidth="1.5"
                strokeOpacity="0.6"
                fill="none"
              />
            )}
            {points.map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={4}
                className="wrapped-hi wrapped-rise"
                fill="currentColor"
                style={{ '--d': `${300 + i * 30}ms`, transformOrigin: `${x}px ${y}px` }}
              />
            ))}
            {more > 0 && (
              <text x={WIDTH} y={HEIGHT / 2 - 10} textAnchor="end" className="fill-current text-[10px] font-bold opacity-80">
                {ui('streak.more', { n: more })}
              </text>
            )}
          </svg>
          <div className="mt-1 flex items-center justify-between text-label-sm opacity-80">
            <span>{formatShortDate(streak.start_date, language)}</span>
            <span>{formatShortDate(streak.end_date, language)}</span>
          </div>
        </div>

        {month && month.entry_count > 0 && (
          <div className="mt-5 border-t border-outline-variant/25 pt-4">
            <p className="text-label-sm opacity-70">{ui('streak.activeMonth')}</p>
            <p className="wrapped-display mt-0.5 text-headline-md">
              {ui('streak.activeMonthValue', { month: monthName(month.month, language), daysText: unit('days', month.entry_count) })}
            </p>
          </div>
        )}
      </section>
    </SlideShell>
  )
}
