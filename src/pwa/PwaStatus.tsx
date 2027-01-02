import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { Button, Overlay } from '../components/ui'
import { Download, X } from 'lucide-react'

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
declare global { interface Window { __unfoundInstall?: { event: InstallEvent | null; installed: boolean } } }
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
  const action = <Button variant={banner ? 'primary' : 'secondary'} onClick={prompt ?? undefined}><Download size={17} /> Install UNFOUND</Button>
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  const android = /Android/i.test(navigator.userAgent)
  return prompt ? action : <Overlay title="Install UNFOUND" trigger={action}>
    {ios ? <p>Open UNFOUND in Safari, tap Share, then Add to Home Screen.</p> : android ?
      <p>In Chrome, open the three-dot menu and choose Install app or Add to Home screen. The native prompt is available only when Chrome offers it.</p> :
      <p>Use your browser’s install icon or menu if installation is available.</p>}
  </Overlay>
}
export function PwaStatus({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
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
    window.addEventListener('online', network); window.addEventListener('offline', network)
    window.addEventListener('unfound-install-change', sync); sync()
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', changed)
      void navigator.serviceWorker.register('/sw.js').then(registration => {
        if (registration.waiting) setWaiting(registration.waiting)
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) setWaiting(worker)
          })
        })
      }).catch(() => { /* The online application remains usable without a service worker. */ })
    }
    return () => {
      window.removeEventListener('online', network); window.removeEventListener('offline', network)
      networkConnection?.removeEventListener('change', quality)
      window.removeEventListener('unfound-install-change', sync)
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('controllerchange', changed)
    }
  }, [])
  const prompt = install ? () => {
    if (window.__unfoundInstall?.event !== install) return
    window.__unfoundInstall.event = null; setInstall(null)
    // prompt() must run directly in the click's user activation.
    void install.prompt().then(() => install.userChoice).then(choice => {
      if (choice.outcome === 'dismissed') { setHidden(true); try { localStorage.setItem('unfound-install-dismissed', '1') } catch { /* unavailable */ } }
    }).catch(() => { /* Browser may reject a stale prompt. */ })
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
    {children}
  </InstallContext.Provider>
}
