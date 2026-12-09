import { useState } from 'react'
import MoodIcon from '../../MoodIcon'
import { getMoodInfo, getTagSemanticIcon } from '../../../utils/moods'
import { formatLongDate, moodVar } from '../../../utils/wrappedModel'
import { SlideShell, useWrappedText } from './shared'

export default function IntroSlide({ data, slide }) {
  const { t, language, ui, tag } = useWrappedText()
  const intro = data.intro_day
  const [photoFailed, setPhotoFailed] = useState(false)
  const mood = getMoodInfo(intro.mood, t)
  const showPhoto = Boolean(intro.photo_url) && !photoFailed
  const tags = (intro.tags || []).slice(0, 2)

  return (
    <SlideShell slide={slide} overline={ui('intro.overline')}>
      <div className="mt-1">
        <p className="wrapped-display wrapped-rise text-[clamp(26px,8vw,32px)] leading-tight">{ui('intro.lead')}</p>
        <p
          className="wrapped-display wrapped-rise wrapped-hi text-[clamp(30px,9.4vw,38px)] italic leading-tight"
          style={{ '--d': '120ms' }}
        >
          {formatLongDate(intro.date, language)}
        </p>
      </div>

      <div className="flex min-h-0 flex-1 items-center">
        <article className="wrapped-polaroid wrapped-paper w-full rounded-xxl border border-outline-variant/20 p-4 shadow-floating" style={{ animationDelay: '220ms' }}>
          {showPhoto ? (
            <img
              src={intro.photo_url}
              alt=""
              className="aspect-[16/10] w-full rounded-md object-cover"
              onError={() => setPhotoFailed(true)}
            />
          ) : (
            <div
              className="relative flex h-28 items-center justify-center overflow-hidden rounded-md sm:h-32"
              style={{ background: `rgb(${moodVar(intro.mood)} / 0.16)` }}
            >
              {[1, 2, 3].map((ring) => (
                <span
                  key={ring}
                  className="absolute rounded-full border"
                  style={{ width: ring * 56, height: ring * 56, borderColor: `rgb(${moodVar(intro.mood)} / 0.28)` }}
                  aria-hidden="true"
                />
              ))}
              <MoodIcon mood={intro.mood} className="relative text-[52px]" />
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-label-sm font-semibold ${mood.bg} ${mood.onContainer}`}>
              <MoodIcon mood={intro.mood} className="text-[16px]" />
              {mood.label}
            </span>
            {tags.map((name) => (
              <span
                key={name}
                className="max-w-[48%] truncate rounded-full bg-surface-container px-2.5 py-1 text-label-sm font-semibold text-on-surface-variant"
              >
                {getTagSemanticIcon(name)} {tag(name)}
              </span>
            ))}
          </div>
          {intro.excerpt && (
            <p className="wrapped-display mt-3 line-clamp-3 break-words text-body-md italic text-on-surface">
              «{intro.excerpt}»
            </p>
          )}
        </article>
      </div>
    </SlideShell>
  )
}
