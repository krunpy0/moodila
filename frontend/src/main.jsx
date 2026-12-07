import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import App from './App.jsx'
import { NotificationsProvider, notifyError } from './components/Notifications.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'

import { initSentry, captureSentryException } from './sentry.js'
import { LanguageProvider } from './context/LanguageContext.jsx'
import { queryKeys } from './api/queryKeys.js'
import { isCancelledRequest } from './utils/errorFeedback.js'
import { clearUserQueryCache } from './utils/sessionCleanup.js'

initSentry()

// Automatically reload the page when a dynamically imported chunk fails to load due to a new deployment
window.addEventListener('vite:preloadError', () => {
  const lastReload = sessionStorage.getItem('last_chunk_reload')
  const now = Date.now()
  if (!lastReload || now - Number(lastReload) > 10000) {
    sessionStorage.setItem('last_chunk_reload', String(now))
    window.location.reload()
  }
})

registerSW({ immediate: true })

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: 1, networkMode: 'always' },
    mutations: { networkMode: 'always' },
  },
  queryCache: new QueryCache({
    onError: (error, query) => {
      if (isCancelledRequest(error)) return
      if (error?.status === 404 && query?.meta?.ignore404) return
      if (error?.status === 401) {
        clearUserQueryCache(queryClient)
        if (query?.queryKey?.[0] !== 'auth') {
          void queryClient.invalidateQueries({ queryKey: queryKeys.session })
        }
        return
      }
      
      // Capture 5xx or unexpected network/runtime exceptions in Sentry
      if (!error?.status || error.status >= 500) {
        const queryKey = query?.meta?.privateFilters ? query.queryKey.slice(0, -1) : query?.queryKey
        captureSentryException(error, { extra: { queryKey } })
      }

      if (!query?.meta?.suppressToast && !query?.meta?.silent) notifyError(error)
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _onMutateResult, mutation) => {
      if (isCancelledRequest(error)) return

      if (!error?.status || error.status >= 500) {
        captureSentryException(error)
      }

      if (!mutation.meta?.suppressToast) notifyError(error)
    },
  }),
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <ThemeProvider>
          <NotificationsProvider>
            <App />
          </NotificationsProvider>
        </ThemeProvider>
      </LanguageProvider>
    </QueryClientProvider>
  </StrictMode>,
)
