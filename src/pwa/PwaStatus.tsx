import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { Button } from '../components/ui'

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
type Connection = EventTarget & { effectiveType?: string }
const connection = () => (navigator as Navigator & { connection?: Connection }).connection
const slowConnection = () => ['slow-2g', '2g'].includes(connection()?.effectiveType ?? '')
export function PwaStatus() {
  const { pathname } = useLocation()
  const [offline, setOffline] = useState(!navigator.onLine)
  const [slow, setSlow] = useState(slowConnection)
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)
  const [install, setInstall] = useState<InstallEvent | null>(null)
  const updating = useRef(false)
  useEffect(() => {
    const network = () => setOffline(!navigator.onLine)
    const quality = () => setSlow(slowConnection())
    const networkConnection = connection()
    networkConnection?.addEventListener('change', quality)
    quality()
    const prompt = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent) }
    const changed = () => { if (updating.current) window.location.reload() }
    window.addEventListener('online', network); window.addEventListener('offline', network)
    window.addEventListener('beforeinstallprompt', prompt)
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
      window.removeEventListener('beforeinstallprompt', prompt)
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('controllerchange', changed)
    }
  }, [])
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !window.matchMedia('(display-mode: standalone)').matches
  return <>
    {offline && <div className="offline-notice" role="status">Offline · Browsing the saved shell. Publishing and claims require a connection.</div>}
    {!offline && slow && <div className="offline-notice" role="status">Slow connection · Uploads and map loading may take longer.</div>}
    {waiting && <div className="offline-notice" role="status">An update is ready. Finish your current task before updating.{' '}
      <Button variant="secondary" onClick={() => { updating.current = true; waiting.postMessage('ACTIVATE_UPDATE') }}>Update now</Button></div>}
    {pathname === '/profile' && (install ? <div className="pwa-install">
      <Button variant="secondary" onClick={() => { void install.prompt().then(() => install.userChoice).finally(() => setInstall(null)) }}>Install UNFOUND</Button>
    </div> : ios ? <div className="pwa-install">To install, choose Share → Add to Home Screen.</div> : null)}
  </>
}
