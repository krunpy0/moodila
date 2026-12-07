import { useAdminEntrySaveCountsQuery } from '../api/queries'
import { useLanguage } from '../context/LanguageContext'
import ErrorNotice from './ErrorNotice'

export default function AdminEntrySaveCounts() {
  const { t, dateLocale } = useLanguage()
  const { data, isPending, error, refetch, isFetching } = useAdminEntrySaveCountsQuery()
  const total = data ? data.quick_mood_log + data.full_form : 0
  const percent = new Intl.NumberFormat(dateLocale, { style: 'percent', maximumFractionDigits: 1 })

  return (
    <section aria-labelledby="entry-save-counts" className="mb-lg space-y-sm rounded-[24px] border border-outline-variant/20 bg-surface-container-lowest p-6 shadow-card">
      <h2 id="entry-save-counts" className="text-title-lg font-bold text-on-surface">{t('admin.entrySaveCounts')}</h2>
      <p className="text-body-sm text-on-surface-variant">{t('admin.entrySaveCountsDesc')}</p>
      {isPending && <p role="status" className="text-body-sm">{t('common.loading')}</p>}
      {error && <ErrorNotice error={error} onRetry={refetch} retrying={isFetching} />}
      {data && (
        <dl className="grid grid-cols-1 gap-sm sm:grid-cols-2">
          {[
            [t('home.quickMoodLog'), data.quick_mood_log],
            [t('admin.fullEntryForm'), data.full_form],
          ].map(([label, count]) => (
            <div key={label} className="rounded-xl bg-surface-container-low p-3">
              <dt className="text-label-md text-on-surface-variant">{label}</dt>
              <dd className="mt-1 flex items-baseline gap-2 tabular-nums text-on-surface">
                <span className="text-title-lg font-bold">{count.toLocaleString(dateLocale)}</span>
                {total > 0 && <span className="text-label-md text-on-surface-variant">{percent.format(count / total)}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
