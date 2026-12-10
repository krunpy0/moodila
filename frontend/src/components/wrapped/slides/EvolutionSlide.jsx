import { moodToUnit, moodVar, orderedSeasons, resolveTemplate, SEASON_ICONS } from '../../../utils/wrappedModel'
import { formatDecimal } from '../../../utils/wrappedModel'
import { smoothLinePath } from '../../../utils/wrappedTopo'
import { SlideShell, useWrappedText } from './shared'

const W = 320
const H = 96
const PAD = 14

export default function EvolutionSlide({ data, slide }) {
  const { t, language, ui, tag } = useWrappedText()
  const seasons = orderedSeasons(data.evolution)
  const points = seasons.map((season, i) => [
    seasons.length === 1 ? W / 2 : PAD + (i * (W - PAD * 2)) / (seasons.length - 1),
    H - PAD - moodToUnit(season.avg_mood) * (H - PAD * 2),
  ])
  const line = smoothLinePath(points)
  const area = points.length > 1 ? `${line}L${points[points.length - 1][0]} ${H}L${points[0][0]} ${H}Z` : ''

  return (
    <SlideShell slide={slide} overline={ui('evolution.overline')}>
      <h2 className="wrapped-display text-headline-xl font-medium leading-tight">{ui('evolution.title')}</h2>

      <div className="wrapped-paper rounded-lg border border-outline-variant/20 p-2 shadow-subtle">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-24 w-full" role="img" aria-label={ui('evolution.curve')}>
          <defs>
            <linearGradient id="wrapped-evo-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="rgb(var(--color-primary))" stopOpacity="0.18" />
              <stop offset="1" stopColor="rgb(var(--color-primary))" stopOpacity="0" />
            </linearGradient>
          </defs>
          {area && <path d={area} fill="url(#wrapped-evo-fill)" />}
          {points.length > 1 && (
            <path
              d={line}
              fill="none"
              stroke="rgb(var(--color-primary))"
              strokeWidth="2.5"
              strokeLinecap="round"
              pathLength="1"
              className="wrapped-path-draw"
              style={{ '--path-len': 1 }}
            />
          )}
          {points.map(([x, y], i) => (
            <circle
              key={seasons[i].season}
              cx={x}
              cy={y}
              r="5.5"
              fill={`rgb(${moodVar(seasons[i].avg_mood)})`}
              stroke="rgb(var(--color-surface-container-lowest))"
              strokeWidth="2"
              className="wrapped-rise"
              style={{ '--d': `${500 + i * 160}ms` }}
            />
          ))}
        </svg>
      </div>

      <ul className="wrapped-paper divide-y divide-outline-variant/15 overflow-hidden rounded-lg border border-outline-variant/20 shadow-subtle">
        {seasons.map((season, i) => (
          <li key={season.season} className="wrapped-rise flex items-center gap-3 px-3 py-2.5" style={{ '--d': `${900 + i * 120}ms` }}>
            <span className="material-symbols-outlined text-[22px] text-on-surface-variant" aria-hidden="true">
              {SEASON_ICONS[season.season]}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-overline uppercase tracking-[0.1em] text-on-surface-variant">
                {ui(`evolution.season.${season.season}`)}
              </p>
              <p className="wrapped-display truncate text-headline-sm font-semibold">
                {resolveTemplate(season, t, language) || ui(`evolution.season.${season.season}`)}
              </p>
            </div>
            {season.top_tag && (
              <span className="max-w-[34%] truncate rounded-full bg-surface-container px-2.5 py-1 text-label-sm font-semibold text-on-surface-variant">
                #{tag(season.top_tag)}
              </span>
            )}
            <span
              className="rounded-full px-2 py-0.5 text-label-sm font-bold tabular-nums"
              style={{ background: `rgb(${moodVar(season.avg_mood)} / 0.16)`, color: `rgb(${moodVar(season.avg_mood)})` }}
            >
              {formatDecimal(season.avg_mood, language)}
            </span>
          </li>
        ))}
      </ul>
    </SlideShell>
  )
}
