import { StrictMode } from 'react'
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

createRoot(document.getElementById('root')!).render(
  <StrictMode><ErrorBoundary><MotionConfig reducedMotion="user"><DemoProvider><BrowserRouter><LocationProvider><App /></LocationProvider></BrowserRouter></DemoProvider></MotionConfig></ErrorBoundary></StrictMode>,
)
