import { useMemo } from 'react'
import { resolveTemplate } from '../../../utils/wrappedModel'
import { topoRings } from '../../../utils/wrappedTopo'
import { SlideShell, useWrappedText } from './shared'

export default function BookSlide({ data, slide }) {
  const { t, language, ui, unit } = useWrappedText()
  const book = data.book
  const title = resolveTemplate(book, t, language)
  const subtitle = resolveTemplate(book.subtitle, t, language)
  const rings = useMemo(
    () => topoRings({ cx: 60, cy: 44, minRadius: 6, maxRadius: 62, rings: 7, seed: data.year + 4, squash: 0.78 }),
    [data.year],
  )

  return (
    <SlideShell slide={slide} overline={ui('book.overline')}>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4">
        <div className="relative w-[min(66%,260px)] max-h-full">
          <div
            className="wrapped-book-in wrapped-book-sheen relative aspect-[3/4] w-full overflow-hidden rounded-l-[5px] rounded-r-[18px] shadow-modal"
            style={{
              background: 'color-mix(in srgb, rgb(var(--slide-accent)) 58%, #1a1612)',
              color: '#F8F5EE',
              borderRight: '4px double rgb(255 255 255 / 0.55)',
            }}
          >
            <span
              className="absolute inset-y-0 left-0 w-4"
              style={{ background: 'linear-gradient(90deg, rgb(0 0 0 / 0.32), rgb(0 0 0 / 0.08) 70%, rgb(255 255 255 / 0.1))', borderRight: '1px solid rgb(0 0 0 / 0.3)' }}
              aria-hidden="true"
            />
            <div className="absolute inset-0 flex flex-col py-5 pl-9 pr-5">
              <p className="text-[9px] font-bold uppercase tracking-[0.18em] opacity-80">MOODILA PRESS · {data.year}</p>
              <div className="my-2 h-px bg-current opacity-35" />
              <p
                className="wrapped-display mt-2 line-clamp-5 break-words text-[clamp(18px,5.4vw,24px)] font-medium leading-snug"
                style={{ textShadow: '0 1px 0 rgb(0 0 0 / 0.22)' }}
              >
                {title}
              </p>
              <svg viewBox="0 0 120 88" className="mx-auto mt-auto w-3/5 opacity-90" fill="none" aria-hidden="true">
                <ellipse cx="60" cy="44" rx="58" ry="42" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2" />
                <clipPath id="wrapped-book-medal">
                  <ellipse cx="60" cy="44" rx="58" ry="42" />
                </clipPath>
                <g clipPath="url(#wrapped-book-medal)">
                  {rings.map((d, i) => (
                    <path key={i} d={d} stroke="currentColor" strokeOpacity={0.22 + i * 0.05} strokeWidth="1" />
                  ))}
                </g>
              </svg>
              <p className="mt-3 text-[9px] font-bold uppercase tracking-[0.14em] opacity-80">
                {ui('book.edition', { pages: unit('pages', book.pages) })}
              </p>
            </div>
          </div>
          <span
            className="absolute -bottom-4 right-8 h-9 w-4 bg-primary"
            style={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%)' }}
            aria-hidden="true"
          />
        </div>
        <div className="wrapped-rise text-center" style={{ '--d': '700ms' }}>
          <p className="wrapped-display text-body-lg italic">
            ~{unit('words', book.words)}
          </p>
          {subtitle && <p className="text-label-sm opacity-75">{subtitle}</p>}
        </div>
      </div>
    </SlideShell>
  )
}
