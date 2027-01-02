import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { MotionConfig } from 'motion/react'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/space-grotesk/600.css'
import '@fontsource/space-grotesk/700.css'
import './styles/global.css'
import { App } from './app/App'
import { DemoProvider } from './demo/context'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LocationProvider } from './geo/location'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { liveMode } from './app/mode'
import { PwaStatus } from './pwa/PwaStatus'

const LiveProvider = lazy(() => import('./services/live/LiveProvider').then(m => ({ default: m.LiveProvider })))
const queryClient = new QueryClient({ defaultOptions: {
  queries: { staleTime: 30_000, gcTime: 60_000, retry: 1, refetchOnWindowFocus: false },
  mutations: { retry: false, gcTime: 0 },
} })
const DataProvider = liveMode ? LiveProvider : DemoProvider
createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary><MotionConfig reducedMotion="user"><QueryClientProvider client={queryClient}>
    <BrowserRouter><Suspense fallback={<main className="content-page" role="status">Loading UNFOUND…</main>}>
      <div className="app-frame"><PwaStatus><LocationProvider demo={!liveMode}><DataProvider><App live={liveMode} /></DataProvider></LocationProvider></PwaStatus></div>
    </Suspense></BrowserRouter>
  </QueryClientProvider></MotionConfig></ErrorBoundary></StrictMode>,
)
