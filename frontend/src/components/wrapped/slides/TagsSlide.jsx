import { getTagSemanticIcon } from '../../../utils/moods'
import { formatDecimal, weekdayName } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

export default function TagsSlide({ data, slide }) {
  const { language, ui, unit, tag } = useWrappedText()
  const { top, booster, best_day: bestDay } = data.tags
  const max = Math.max(1, top[0]?.entry_count || 1)

  return (
    <SlideShell slide={slide} overline={ui('tags.overline')}>
      <h2 className="wrapped-display text-headline-xl font-medium leading-tight">{ui('tags.title')}</h2>

      <ol className="flex flex-col gap-2.5">
        {top.map((item, i) => (
          <li key={item.tag} className="wrapped-from-left" style={{ '--d': `${i * 90}ms` }}>
            <div className="flex items-baseline gap-3">
              <span className="w-6 text-label-sm font-bold tabular-nums opacity-60">{String(i + 1).padStart(2, '0')}</span>
              <span
                className={`min-w-0 flex-1 truncate font-semibold ${i === 0 ? 'text-headline-md' : 'text-body-lg'}`}
              >
                <span aria-hidden="true">{getTagSemanticIcon(item.tag)}</span> {tag(item.tag)}
              </span>
              <span className="text-label-sm font-semibold tabular-nums opacity-70">{unit('daysShort', item.entry_count)}</span>
            </div>
            <div className="ml-9 mt-1 h-2 overflow-hidden rounded-full bg-surface-container-high/70">
              <div
                className="wrapped-grow-x h-full rounded-full bg-primary"
                style={{ width: `${Math.max(6, (item.entry_count / max) * 100)}%`, opacity: i === 0 ? 1 : 0.75, '--d': `${200 + i * 90}ms` }}
              />
            </div>
          </li>
        ))}
      </ol>

      {(booster || bestDay) && (
        <div className="mt-auto grid grid-cols-2 gap-2">
          {booster ? (
            <div className="wrapped-rise rounded-lg bg-mood-rad-container/70 p-3 text-on-mood-rad-container" style={{ '--d': '650ms' }}>
              <p className="text-overline uppercase tracking-[0.1em] opacity-80">✦ {ui('tags.booster')}</p>
              <p className="mt-1 truncate text-headline-sm font-semibold">{tag(booster.tag)}</p>
              <p className="text-label-sm tabular-nums opacity-80">{ui('tags.avg', { avg: formatDecimal(booster.avg_mood, language) })}</p>
            </div>
          ) : (
            <span />
          )}
          {bestDay ? (
            <div className="wrapped-rise rounded-lg bg-tertiary-container/70 p-3 text-on-tertiary-container" style={{ '--d': '740ms' }}>
              <p className="text-overline uppercase tracking-[0.1em] opacity-80">✦ {ui('tags.bestDay')}</p>
              <p className="mt-1 truncate text-headline-sm font-semibold">{weekdayName(bestDay.day, language)}</p>
              <p className="text-label-sm tabular-nums opacity-80">{ui('tags.avg', { avg: formatDecimal(bestDay.avg_mood, language) })}</p>
            </div>
          ) : (
            <span />
          )}
        </div>
      )}
    </SlideShell>
  )
}
