import useCountUp from '../useCountUp'
import { moodVar, formatDecimal, formatNumber } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

export default function NumbersSlide({ data, slide }) {
  const { language, ui, unit } = useWrappedText()
  const n = data.numbers
  const count = useCountUp(n.entry_count)
  const gentle = data.gentle_tone
  const distribution = (n.mood_distribution || []).filter((item) => item.count > 0).sort((a, b) => b.mood - a.mood)
  const total = distribution.reduce((sum, item) => sum + item.count, 0) || 1
  const minutes = Math.max(1, Math.round((n.audio_seconds || 0) / 60))

  const cards = []
  if (n.word_count > 0) cards.push({ key: 'words', value: formatNumber(n.word_count, language), label: ui('numbers.words') })
  if (n.photo_count > 0) cards.push({ key: 'photos', value: formatNumber(n.photo_count, language), label: ui('numbers.photos') })

  return (
    <SlideShell slide={slide} overline={ui('numbers.overline')}>
      <div className="mt-1 flex flex-col items-center text-center">
        <p className="wrapped-num text-[clamp(64px,18vw,88px)]" aria-label={String(n.entry_count)}>
          {formatNumber(count, language)}
        </p>
        <p className="wrapped-display wrapped-rise text-headline-lg font-medium italic" style={{ '--d': '200ms' }}>
          {gentle ? ui('numbers.daysLabelGentle') : ui('numbers.daysLabel')}
        </p>
        <span className="wrapped-rise wrapped-glass mt-2 rounded-full px-3 py-1 text-label-sm font-semibold" style={{ '--d': '300ms' }}>
          {ui('numbers.percent', { percent: formatDecimal(n.year_percent, language, 0) })}
        </span>
      </div>

      <div className="mt-1">
        <p className="mb-2 text-label-sm opacity-70">{ui('numbers.distribution')}</p>
        <div
          className="flex h-3.5 w-full gap-[3px] overflow-hidden rounded-full"
          role="img"
          aria-label={distribution.map((item) => `${item.mood}: ${Math.round(item.percentage)}%`).join(', ')}
        >
          {distribution.map((item, i) => (
            <span
              key={item.mood}
              className="wrapped-grow-x h-full rounded-full"
              style={{ flexGrow: item.count / total, flexBasis: 0, minWidth: 6, background: `rgb(${moodVar(item.mood)})`, '--d': `${350 + i * 80}ms` }}
            />
          ))}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-label-sm tabular-nums opacity-85">
          {distribution.map((item) => (
            <li key={item.mood} className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: `rgb(${moodVar(item.mood)})` }} aria-hidden="true" />
              {item.mood}: {Math.round(item.percentage)}%
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto flex flex-col gap-2">
        {cards.length > 0 && (
          <div className={`grid gap-2 ${cards.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {cards.map((card, i) => (
              <div
                key={card.key}
                className="wrapped-rise wrapped-paper rounded-lg border border-outline-variant/20 p-3 shadow-subtle"
                style={{ '--d': `${600 + i * 90}ms` }}
              >
                <p className="wrapped-num text-[26px]">{card.value}</p>
                <p className="mt-1 text-label-sm text-on-surface-variant">{card.label}</p>
              </div>
            ))}
          </div>
        )}
        {n.audio_seconds > 0 && (
          <div
            className="wrapped-rise wrapped-paper flex items-center gap-2 rounded-full border border-outline-variant/20 px-4 py-2.5 shadow-subtle"
            style={{ '--d': `${600 + cards.length * 90}ms` }}
          >
            <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">mic</span>
            <span className="text-label-lg font-semibold">
              {unit('minutes', minutes)} · {ui('numbers.voice')}
            </span>
          </div>
        )}
      </div>
    </SlideShell>
  )
}
