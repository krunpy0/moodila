import { formatLongDate, resolveTemplate } from '../../utils/wrappedModel'
import { WrappedButton, WrappedIcon, WrappedYearPicker } from './WrappedControls'
import { useWrappedText } from './slides/shared'

export default function WrappedHub({ data, slides, onOpen, onBack, onClose, onYearChange }) {
  const { t, ui, unit, language, tag } = useWrappedText()
  const daysText = unit('days', data.numbers.entry_count)
  const archetype = resolveTemplate(data.archetype, t, language)
  const previews = {
    intro: formatLongDate(data.intro_day?.date, language),
    numbers: daysText,
    streak: unit('days', data.streak?.days ?? 0),
    quiz: ui('hub.quizPending'),
    evolution: ui('hub.seasonsCount', { count: data.evolution?.seasons?.length ?? 0 }),
    photoMemories: unit('photos', data.photo_memories?.items?.length ?? 0),
    tags: data.tags?.top?.slice(0, 2).map(({ tag: name }) => tag(name)).join(' · '),
    archetype,
    openness: resolveTemplate(data.openness_status, t, language),
    social: data.social?.top_supporter?.display_name || data.social?.top_supporter?.username
      || data.social?.top_commenter?.display_name || data.social?.top_commenter?.username
      || data.social?.top_recipient?.display_name || data.social?.top_recipient?.username
      || unit('reactions', (data.social?.received?.reactions ?? 0) + (data.social?.given?.reactions ?? 0)),
    book: resolveTemplate(data.book, t, language),
    receipt: ui('hub.twelveMonths'),
    timeMachine: `${data.time_machine?.previous?.year} → ${data.year}`,
    share: ui('hub.exportPng'),
  }

  return (
    <section className="wrapped-hub h-full overflow-y-auto" aria-labelledby="wrapped-hub-title">
      <div className="mx-auto max-w-4xl px-5 sm:px-8">
        <header className="mb-7 flex items-center gap-2">
          <button type="button" autoFocus onClick={onBack} className="wrapped-control mr-auto gap-2 rounded-full px-3 text-label-lg">
            <WrappedIcon name="arrow_back" />
            {ui('hub.back')}
          </button>
          <WrappedYearPicker data={data} onYearChange={onYearChange} />
          <WrappedButton icon="close" label={ui('close')} onClick={onClose} />
        </header>

        <h1 id="wrapped-hub-title" className="wrapped-display text-[clamp(32px,7vw,48px)] font-bold leading-tight">{ui('hub.title', { year: data.year })}</h1>
        <p className="mt-2 text-body-md text-on-surface-variant">{archetype ? ui('hub.subtitle', { daysText, archetype }) : daysText}</p>

        <button type="button" onClick={() => onOpen('opener')} className="wrapped-hub-tile wrapped-slide bg-primary-container mt-6 flex w-full items-center justify-between gap-3 rounded-2xl p-5 text-left">
          <span className="wrapped-display text-headline-md">{ui('hub.start')}</span>
          <WrappedIcon name="play_arrow" />
        </button>

        <ul className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
          {slides.filter(({ id }) => id !== 'opener').map(({ id }) => (
            <li key={id} className={id === 'archetype' ? 'col-span-2' : ''}>
              <button type="button" onClick={() => onOpen(id)} className={`wrapped-hub-tile wrapped-slide h-full w-full rounded-2xl p-4 text-left ${id === 'archetype' ? 'bg-primary-container' : 'bg-surface-container-lowest'}`}>
                <span className="block text-label-md text-on-surface-variant">{ui(`hub.tiles.${id}`)}</span>
                <span className="wrapped-display mt-1 block break-words text-title-medium">{previews[id]}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
