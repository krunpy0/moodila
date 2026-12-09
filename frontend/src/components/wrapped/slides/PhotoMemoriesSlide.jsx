import { useState } from 'react'
import MoodIcon from '../../MoodIcon'
import { getMoodInfo, getTagSemanticIcon } from '../../../utils/moods'
import { formatLongDate, formatShortDate, moodVar } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

const TILTS = ['-0.7deg', '0.7deg', '0.6deg', '-0.6deg']

function PhotoCard({ item, index, single, wide, gentle, t, language, tag }) {
  const [failed, setFailed] = useState(false)
  const mood = getMoodInfo(item.mood, t)
  const showPhoto = Boolean(item.photo_url) && !failed
  const tags = (item.tags || []).slice(0, single ? 2 : 1)
  const aspectClass = single
    ? 'aspect-[4/3]'
    : wide
      ? 'aspect-[16/9]'
      : 'aspect-[4/3]'
  const dateText = single ? formatLongDate(item.date, language) : formatShortDate(item.date, language)

  return (
    <article
      className={`wrapped-polaroid wrapped-paper flex min-h-0 flex-col rounded-2xl border border-outline-variant/20 shadow-card ${single ? 'p-3.5' : 'p-2'}`}
      style={{
        animationDelay: `${140 + index * 90}ms`,
        rotate: gentle || single ? undefined : TILTS[index % TILTS.length],
      }}
    >
      {showPhoto ? (
        <img
          src={item.photo_url}
          alt=""
          className={`${aspectClass} w-full rounded-xl object-cover`}
          onError={() => setFailed(true)}
        />
      ) : (
        <div
          className={`${aspectClass} relative flex w-full items-center justify-center overflow-hidden rounded-xl`}
          style={{ background: `rgb(${moodVar(item.mood)} / 0.16)` }}
        >
          <MoodIcon mood={item.mood} className={single ? 'text-[52px]' : 'text-[36px]'} />
        </div>
      )}

      <div className={`flex flex-wrap items-center gap-1.5 ${single ? 'mt-3' : 'mt-2'}`}>
        <span className={`inline-flex items-center gap-1 rounded-full font-semibold ${single ? 'px-2.5 py-1 text-label-sm' : 'px-2 py-0.5 text-[11px]'} ${mood.bg} ${mood.onContainer}`}>
          <MoodIcon mood={item.mood} className={single ? 'text-[16px]' : 'text-[14px]'} />
          <span>{dateText}</span>
        </span>
        {tags.map((name) => (
          <span
            key={name}
            className={`min-w-0 truncate rounded-full bg-surface-container font-semibold text-on-surface-variant ${single ? 'max-w-[48%] px-2.5 py-1 text-label-sm' : 'max-w-full px-2 py-0.5 text-[11px]'}`}
          >
            <span aria-hidden="true">{getTagSemanticIcon(name)}</span> {tag(name)}
          </span>
        ))}
      </div>
    </article>
  )
}

export default function PhotoMemoriesSlide({ data, slide }) {
  const { t, language, ui, unit, tag } = useWrappedText()
  const items = (data.photo_memories?.items || []).slice(0, 4)
  if (!items.length) return null

  const totalPhotos = data.numbers?.photo_count || items.length
  const single = items.length === 1
  const twoUp = items.length === 2
  const threeUp = items.length === 3

  return (
    <SlideShell slide={slide} overline={ui('photoMemories.overline')}>
      <div>
        <h2 className="wrapped-display wrapped-rise text-[clamp(24px,7vw,30px)] font-medium leading-tight">
          {ui('photoMemories.title')}
        </h2>
        {totalPhotos > items.length && (
          <p className="wrapped-rise mt-1 text-label-sm text-on-surface-variant" style={{ '--d': '80ms' }}>
            {ui('photoMemories.subtitle', { shown: items.length, totalText: unit('photos', totalPhotos) })}
          </p>
        )}
      </div>

      <div className="flex min-h-0 flex-1 items-center">
        {single && (
          <div className="w-full">
            <PhotoCard item={items[0]} index={0} single gentle={data.gentle_tone} t={t} language={language} tag={tag} />
          </div>
        )}

        {twoUp && (
          <div className="grid w-full grid-cols-1 gap-3">
            {items.map((item, index) => (
              <PhotoCard key={item.date} item={item} index={index} wide gentle={data.gentle_tone} t={t} language={language} tag={tag} />
            ))}
          </div>
        )}

        {threeUp && (
          <div className="grid w-full grid-cols-2 gap-2.5">
            <div className="col-span-2">
              <PhotoCard item={items[0]} index={0} wide gentle={data.gentle_tone} t={t} language={language} tag={tag} />
            </div>
            {items.slice(1).map((item, index) => (
              <PhotoCard key={item.date} item={item} index={index + 1} gentle={data.gentle_tone} t={t} language={language} tag={tag} />
            ))}
          </div>
        )}

        {items.length >= 4 && (
          <div className="grid w-full grid-cols-2 gap-2.5">
            {items.map((item, index) => (
              <PhotoCard key={item.date} item={item} index={index} gentle={data.gentle_tone} t={t} language={language} tag={tag} />
            ))}
          </div>
        )}
      </div>
    </SlideShell>
  )
}
