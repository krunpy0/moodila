import MoodIcon from '../../MoodIcon'
import { getMoodInfo } from '../../../utils/moods'
import { formatDecimal, formatNumber, moodVar } from '../../../utils/wrappedModel'
import useCountUp from '../useCountUp'
import { useWrappedText } from './shared'

export default function NumbersSlide({ data }) {
  const { language, t, ui, unit } = useWrappedText()
  const numbers = data.numbers
  const count = useCountUp(numbers.entry_count)
  const distribution = (numbers.mood_distribution ?? [])
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.mood - a.mood)
  const extras = [
    numbers.word_count > 0 && { icon: 'notes', value: unit('words', numbers.word_count) },
    numbers.photo_count > 0 && { icon: 'photo', value: unit('photos', numbers.photo_count) },
    numbers.audio_seconds > 0 && {
      icon: 'mic',
      value: `${unit('minutes', Math.max(1, Math.round(numbers.audio_seconds / 60)))} · ${ui('numbers.voice')}`,
    },
  ].filter(Boolean)

  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-5 px-1 py-3 sm:px-3">
      <header>
        <h2 className="text-headline-xl">{ui('numbers.overline')}</h2>
        <dl className="mt-3">
          <dt className="text-body-sm text-on-surface-variant">{ui('numbers.daysLabel')}</dt>
          <dd className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-display-xl tabular-nums" aria-label={String(numbers.entry_count)}>{formatNumber(count, language)}</span>
            <span className="text-body-sm text-on-surface-variant">{ui('numbers.percent', { percent: formatDecimal(numbers.year_percent, language, 0) })}</span>
          </dd>
        </dl>
      </header>

      {distribution.length > 0 && (
        <section aria-labelledby="wrapped-mood-distribution" className="wrapped-rise rounded-2xl bg-surface-container-lowest p-4 shadow-card">
          <h3 id="wrapped-mood-distribution" className="text-headline-sm">{ui('numbers.distribution')}</h3>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full" aria-hidden="true">
            {distribution.map(({ mood, count }) => (
              <span key={mood} className="wrapped-grow-x h-full" style={{ flex: `${count} 1 0`, background: `rgb(${moodVar(mood)})` }} />
            ))}
          </div>
          <ul className="mt-3 grid gap-y-1">
            {distribution.map(({ mood, percentage }) => {
              const info = getMoodInfo(mood, t)
              return (
                <li key={mood} className="flex min-w-0 items-center gap-2.5 text-body-sm">
                  <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full ${info.bg}`}>
                    <MoodIcon mood={mood} className="text-[18px]" filled={false} />
                  </span>
                  <span className="min-w-0 grow">{info.label}</span>
                  <span className="tabular-nums text-on-surface-variant">{formatDecimal(percentage, language, 0)}%</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {extras.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-body-sm text-on-surface-variant">
          {extras.map(({ icon, value }) => (
            <li key={icon} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">{icon}</span>
              {value}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
