import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { Button } from '../components/ui'
import { Download, X } from 'lucide-react'
import { PwaDiagnostics } from './PwaDiagnostics'

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
declare global { interface Window { __unfoundInstall?: { event: InstallEvent | null; installed: boolean; offered: boolean } } }

type Connection = EventTarget & { effectiveType?: string }
const connection = () => (navigator as Navigator & { connection?: Connection }).connection
const slowConnection = () => ['slow-2g', '2g'].includes(connection()?.effectiveType ?? '')
const InstallContext = createContext<{ installed: boolean; prompt: (() => void) | null }>({ installed: false, prompt: null })
function standalone() {
  return window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
}
function dismissed() { try { return localStorage.getItem('unfound-install-dismissed') === '1' } catch { return false } }
export function InstallControl({ banner = false }: { banner?: boolean }) {
  const { installed, prompt } = useContext(InstallContext)
  if (installed) return null
  if (prompt) return <Button variant={banner ? 'primary' : 'secondary'} onClick={prompt}><Download size={17} /> Install UNFOUND</Button>
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  const android = /Android/i.test(navigator.userAgent)
  return <details className="install-help"><summary>Installation help</summary>
    <p>{ios ? 'In Safari, tap Share, then Add to Home Screen.' : android ?
      'In Chrome, open the three-dot menu and choose Install app or Add to Home screen.' :
      'Use your browser’s install icon or menu if installation is available.'}</p>
  </details>
}
export function PwaStatus({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation()
  const [offline, setOffline] = useState(!navigator.onLine)
  const [slow, setSlow] = useState(slowConnection)
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)
  const [install, setInstall] = useState<InstallEvent | null>(() => window.__unfoundInstall?.event ?? null)
  const [installed, setInstalled] = useState(() => window.__unfoundInstall?.installed || standalone())
  const [hidden, setHidden] = useState(dismissed)
  const updating = useRef(false)
  useEffect(() => {
    const network = () => setOffline(!navigator.onLine)
    const quality = () => setSlow(slowConnection())
    const networkConnection = connection()
    networkConnection?.addEventListener('change', quality)
    quality()
    const sync = () => { setInstall(window.__unfoundInstall?.event ?? null); setInstalled(window.__unfoundInstall?.installed || standalone()) }
    const changed = () => { if (updating.current) window.location.reload() }
    let registration: ServiceWorkerRegistration | undefined
    let lastCheck = 0
    const check = () => {
      if (document.visibilityState !== 'visible' || !registration || Date.now() - lastCheck < 60000) return
      lastCheck = Date.now()
      void registration.update().catch(() => { /* Offline or update unavailable. */ })
    }
    const watch = () => {
      if (!registration) return
      if (registration.waiting && navigator.serviceWorker.controller) setWaiting(registration.waiting)
      const worker = registration.installing
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) setWaiting(registration?.waiting ?? worker)
      })
    }
    window.addEventListener('online', network); window.addEventListener('offline', network)
    window.addEventListener('unfound-install-change', sync); sync()
    document.addEventListener('visibilitychange', check)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', changed)
      void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(result => {
        registration = result
        watch(); registration.addEventListener('updatefound', watch); check()
      }).catch(() => { /* The online application remains usable without a service worker. */ })
    }
    return () => {
      window.removeEventListener('online', network); window.removeEventListener('offline', network)
      networkConnection?.removeEventListener('change', quality)
      window.removeEventListener('unfound-install-change', sync)
      document.removeEventListener('visibilitychange', check)
      registration?.removeEventListener('updatefound', watch)
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('controllerchange', changed)
    }
  }, [])
  const prompt = install ? () => {
    if (window.__unfoundInstall?.event !== install) return
    window.__unfoundInstall.event = null; setInstall(null)
    // The browser requires prompt() in the click's user activation.
    try {
      void install.prompt().then(() => install.userChoice).then(choice => {
        if (choice.outcome === 'dismissed') { setHidden(true); try { localStorage.setItem('unfound-install-dismissed', '1') } catch { /* unavailable */ } }
      }).catch(() => { /* Browser may reject a stale prompt. */ })
    } catch { /* Browser may reject a stale prompt. */ }
  } : null
  return <InstallContext.Provider value={{ installed, prompt }}>
    {offline && <div className="offline-notice" role="status">Offline · Browsing the saved shell. Publishing and claims require a connection.</div>}
    {!offline && slow && <div className="offline-notice" role="status">Slow connection · Uploads and map loading may take longer.</div>}
    {waiting && <div className="offline-notice" role="status">An update is ready. Finish your current task before updating.{' '}
      <Button variant="secondary" onClick={() => { updating.current = true; waiting.postMessage('ACTIVATE_UPDATE') }}>Update now</Button></div>}
    {(pathname === '/explore' || pathname === '/') && !installed && !hidden && <aside className="install-banner" aria-label="Install UNFOUND">
      <img src="/icons/unfound-192.png" alt="" /><div><strong>Keep UNFOUND close</strong><small>Add it to your home screen.</small></div>
      <InstallControl banner /><button className="install-dismiss" aria-label="Dismiss install suggestion" onClick={() => {
        setHidden(true); try { localStorage.setItem('unfound-install-dismissed', '1') } catch { /* unavailable */ }
      }}><X size={18} /></button>
    </aside>}
    {new URLSearchParams(search).get('pwa-debug') === '1' && <PwaDiagnostics />}
    {children}
  </InstallContext.Provider>
}
