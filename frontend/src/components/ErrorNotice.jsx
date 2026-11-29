import { useLanguage } from '../context/LanguageContext'
import { errorMessage } from '../utils/errorFeedback'

export default function ErrorNotice({ error, onRetry, retrying = false }) {
  const { t } = useLanguage()

  return (
    <div className="flex flex-wrap items-center gap-x-sm gap-y-1 rounded-xl bg-error-container px-md py-sm text-on-error-container">
      <p role="alert" className="flex min-w-0 flex-1 items-start gap-xs text-body-sm">
        <span className="material-symbols-outlined shrink-0 text-[20px]" aria-hidden="true">error</span>
        {errorMessage(error, t)}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} disabled={retrying} className="min-h-11 rounded-lg px-sm text-label-md font-semibold underline underline-offset-4 disabled:opacity-60">
          {retrying ? t('common.loading') : t('errors.retry')}
        </button>
      )}
    </div>
  )
}
