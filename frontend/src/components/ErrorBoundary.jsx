import React from 'react'
import { captureSentryException } from '../sentry'
import { useLanguage } from '../context/LanguageContext'

function isChunkLoadError(error) {
  if (!error) return false
  const msg = error.message || (typeof error === 'string' ? error : '') || ''
  return (
    msg.includes('is not a valid JavaScript MIME type') ||
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Importing a module script failed')
  )
}

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    if (isChunkLoadError(error)) {
      const lastReload = sessionStorage.getItem('last_chunk_reload')
      const now = Date.now()
      if (!lastReload || now - Number(lastReload) > 10000) {
        sessionStorage.setItem('last_chunk_reload', String(now))
        window.location.reload()
        return
      }
    }

    console.error('Unhandled React render error caught by ErrorBoundary:', error, errorInfo)
    captureSentryException(error, { extra: errorInfo })
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback({ error: this.state.error, resetErrorBoundary: this.handleReset })
      }
      const { t } = this.props

      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background px-container-margin py-xl text-center text-on-background">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-error-container text-error">
            <span className="material-symbols-outlined text-[36px]">warning</span>
          </div>
          <h1 role="alert" className="mt-md text-headline-md font-bold text-on-surface">{t('errors.pageTitle')}</h1>
          <p className="mt-xs max-w-xs text-body-sm text-on-surface-variant">
            {t('errors.generic')}
          </p>
          <div className="mt-lg flex gap-sm">
            <button
              type="button"
              onClick={this.handleReset}
              className="rounded-full bg-surface-container-high px-md py-xs text-label-md font-semibold text-on-surface transition-colors hover:bg-surface-container-highest"
            >
              {t('errors.retry')}
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-primary px-md py-xs text-label-md font-semibold text-on-primary transition-opacity hover:opacity-90"
            >
              {t('errors.pageReload')}
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default function LocalizedErrorBoundary(props) {
  const { t } = useLanguage()
  return <ErrorBoundary {...props} t={t} />
}
