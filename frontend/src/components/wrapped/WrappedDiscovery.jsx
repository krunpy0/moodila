import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppFeaturesQuery, useWrappedQuery } from '../../api/queries'
import { haptics } from '../../utils/haptics'
import { useWrappedText } from './slides/shared'

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'

export function WrappedPromo() {
  const { data } = useAppFeaturesQuery()
  const feature = data?.wrapped
  if (!feature?.enabled || !feature.promo_active) return null
  return <Promo key={feature.active_year} year={feature.active_year} />
}

function Promo({ year }) {
  const { ui } = useWrappedText()
  const key = `moodila_wrapped_dismissed_${year}`
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(key) === '1'
    } catch {
      return false
    }
  })
  if (dismissed) return null

  function dismiss() {
    haptics.selection()
    setDismissed(true)
    try {
      localStorage.setItem(key, '1')
    } catch {
      // The banner can still be dismissed for this visit.
    }
  }

  return (
    <section className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary-container/70 via-surface-container-lowest to-tertiary-container/45 p-md shadow-card sm:p-lg lg:rounded-xxl">
      <svg aria-hidden="true" viewBox="0 0 240 180" className="pointer-events-none absolute -bottom-10 -right-10 w-64 fill-none stroke-primary/20">
        <path d="M8 182C71 144 41 96 98 72s109 5 143-57M30 182C89 151 60 111 111 88s101 4 130-52M55 182c57-25 28-59 70-78s90 3 116-44" />
      </svg>
      <button type="button" onClick={dismiss} aria-label={ui('promo.dismiss')} className={`absolute right-2 top-2 grid size-11 place-items-center rounded-full hover:bg-primary/10 ${FOCUS}`}>
        <span className="material-symbols-outlined text-[22px]" aria-hidden="true">close</span>
      </button>
      <h3 className="relative pr-10 text-headline-md text-on-surface">{ui('promo.title')}</h3>
      <p className="relative mt-1 max-w-[34ch] text-body-sm text-on-surface-variant">{ui('promo.description')}</p>
      <Link to={`/wrapped/${year}`} onClick={() => haptics.selection()} className={`relative mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-label-lg font-semibold text-on-primary ${FOCUS}`}>
        {ui('promo.cta', { year })}
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
      </Link>
    </section>
  )
}

export function WrappedArchive({ className }) {
  const { ui, t } = useWrappedText()
  const { data: features } = useAppFeaturesQuery()
  const feature = features?.wrapped
  const enabled = Boolean(feature?.enabled && feature.active_year)
  const { data, error, refetch, isFetching } = useWrappedQuery(feature?.active_year, undefined, enabled)
  if (!enabled || error?.status === 404) return null

  const years = data?.available_years ?? []
  const visibleYears = feature.promo_active
    ? [...new Set([feature.active_year, ...years])]
    : years
  if (data && visibleYears.length === 0) return null

  return (
    <section className={className} aria-labelledby="wrapped-archive-title">
      <h2 id="wrapped-archive-title" className="text-headline-sm">{ui('archive.title')}</h2>
      <p className="mt-1 text-body-sm text-on-surface-variant">{ui('archive.description')}</p>
      {error ? (
        <button type="button" onClick={() => void refetch()} className={`mt-2 min-h-11 rounded-full px-3 text-label-lg text-primary ${FOCUS}`}>
          {t('errors.retry')}
        </button>
      ) : visibleYears.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2">
          {visibleYears.map((year) => {
            const featured = year === feature.active_year
            return (
              <li key={year}>
                <Link
                  to={`/wrapped/${year}`}
                  onClick={() => haptics.selection()}
                  aria-label={ui('archive.open', { year })}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-label-lg font-semibold ${FOCUS} ${featured ? 'bg-primary text-on-primary' : 'bg-surface-container hover:bg-surface-container-high'}`}
                >
                  {year}
                  {featured && feature.promo_active && <span className="text-label-sm">{ui('archive.new')}</span>}
                </Link>
              </li>
            )
          })}
        </ul>
      ) : isFetching && <p role="status" className="mt-2 text-body-sm">{t('common.loading')}</p>}
    </section>
  )
}
