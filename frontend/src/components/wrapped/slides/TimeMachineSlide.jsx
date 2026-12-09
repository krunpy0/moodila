import { haptics } from '../../../utils/haptics'
import ErrorNotice from '../../ErrorNotice'
import { getTagSemanticIcon } from '../../../utils/moods'
import { compareCandidates, entryChangePercent, formatDecimal, formatSigned } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

function YearCard({ year, entries, avg, topTag, now, ui, unit, language, tag, deltas, className = '', style }) {
  return (
    <div className={`wrapped-paper rounded-lg border border-outline-variant/20 p-4 ${className}`} style={style}>
      <div className="flex items-center justify-between">
        <p className="wrapped-num text-[28px]">{year}</p>
        {now && (
          <span className="rounded-full bg-primary px-2.5 py-0.5 text-overline uppercase tracking-[0.1em] text-on-primary">
            ✦ {ui('timeMachine.now')}
          </span>
        )}
      </div>
      <p className="mt-1 text-body-sm tabular-nums text-on-surface-variant">
        {unit('days', entries)} · {ui('timeMachine.avg', { avg: formatDecimal(avg, language) })}
        {!now && topTag ? ` · #${tag(topTag)}` : ''}
      </p>
      {now && topTag && (
        <p className="mt-2 truncate text-body-md font-semibold">
          {ui('timeMachine.topTag')}: {getTagSemanticIcon(topTag)} {tag(topTag)}
        </p>
      )}
      {deltas}
    </div>
  )
}

export default function TimeMachineSlide({ data, slide, ctx }) {
  const { language, ui, unit, tag } = useWrappedText()
  const tm = data.time_machine
  const { previous, current } = tm
  const years = compareCandidates(data)
  const percent = entryChangePercent(tm)
  const pending = ctx.timeMachine.pending

  const chip = (positive, text) => (
    <span
      className={`rounded-full px-2.5 py-1 text-label-sm font-bold tabular-nums ${
        positive ? 'bg-mood-rad-container text-on-mood-rad-container' : 'bg-secondary-container text-on-secondary-container'
      }`}
    >
      {text}
    </span>
  )

  const summary =
    tm.entry_count_delta > 0
      ? ui('timeMachine.moreWrites', { percent })
      : tm.entry_count_delta < 0
        ? ui('timeMachine.fewerWrites', { year: current.year, daysText: unit('days', current.entry_count) })
        : ui('timeMachine.sameWrites')

  return (
    <SlideShell slide={slide} overline={ui('timeMachine.overline')}>
      <h2 className="wrapped-display text-headline-xl font-medium leading-tight">{ui('timeMachine.title')}</h2>

      <div className={`flex min-h-0 flex-1 flex-col justify-center transition-opacity duration-normal ${pending ? 'opacity-60' : ''}`}>
        <YearCard
          year={previous.year}
          entries={previous.entry_count}
          avg={previous.avg_mood}
          topTag={previous.top_tag}
          ui={ui}
          unit={unit}
          language={language}
          tag={tag}
          className="wrapped-rise origin-bottom scale-[0.95] opacity-80"
        />
        <div className="wrapped-stamp-in z-10 -my-1 flex items-center justify-center gap-2 py-3" style={{ '--d': '500ms' }}>
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_downward</span>
          {chip(tm.avg_mood_delta >= 0, ui('timeMachine.deltaMood', { value: formatSigned(tm.avg_mood_delta, language) }))}
        </div>
        <YearCard
          year={current.year}
          entries={current.entry_count}
          avg={current.avg_mood}
          topTag={current.top_tag}
          now
          ui={ui}
          unit={unit}
          language={language}
          tag={tag}
          className="wrapped-rise shadow-floating"
          style={{ '--d': '220ms' }}
          deltas={
            <div className="mt-3 flex flex-wrap gap-2">
              {chip(
                tm.entry_count_delta >= 0,
                `${tm.entry_count_delta > 0 ? '+' : tm.entry_count_delta < 0 ? '−' : ''}${unit('days', Math.abs(tm.entry_count_delta))}`,
              )}
            </div>
          }
        />
        <p className="wrapped-rise mt-3 text-center text-body-md opacity-85" style={{ '--d': '700ms' }} aria-live="polite">
          {summary}
        </p>
      </div>

      {years.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label={ui('timeMachine.pickYear')} data-interactive="true">
          {years.map((year) => {
            const active = previous.year === year
            return (
              <button
                key={year}
                type="button"
                data-interactive="true"
                aria-pressed={active}
                onClick={() => {
                  if (active) return
                  haptics.selection()
                  ctx.pause()
                  ctx.timeMachine.setCompareYear(year)
                }}
                className={`min-h-[44px] min-w-[64px] rounded-full px-4 text-label-lg font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  active ? 'bg-primary text-on-primary' : 'wrapped-glass'
                }`}
              >
                {year}
              </button>
            )
          })}
          <span className="inline-flex min-h-[44px] min-w-[64px] items-center justify-center rounded-full px-4 text-label-lg font-semibold tabular-nums opacity-60 wrapped-glass" aria-disabled="true">
            {current.year}
          </span>
        </div>
      )}
      {ctx.timeMachine.error && (
        <ErrorNotice error={ctx.timeMachine.error} onRetry={ctx.timeMachine.retry} retrying={pending} />
      )}
    </SlideShell>
  )
}
