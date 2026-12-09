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
      <p className="text-body-md opacity-75">{ui('streak.lead')}</p>
      <div className="flex flex-col items-center text-center">
        <p className="wrapped-num text-[clamp(68px,19vw,92px)]" aria-label={String(streak.days)}>
          {count}
        </p>
        <p className="wrapped-display wrapped-rise text-[clamp(26px,8vw,32px)] italic" style={{ '--d': '160ms' }}>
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

      {month && month.days > 0 && (
        <div className="wrapped-glass wrapped-rise mt-auto rounded-lg p-3" style={{ '--d': '750ms' }}>
          <p className="text-label-sm opacity-70">{ui('streak.activeMonth')}</p>
          <p className="wrapped-display mt-0.5 text-headline-md">
            {ui('streak.activeMonthValue', { month: monthName(month.month, language), daysText: unit('days', month.days) })}
          </p>
        </div>
      )}
    </SlideShell>
  )
}
