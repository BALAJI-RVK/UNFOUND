import { useEffect, useState } from 'react'
import { Button } from '../components/ui'

function workerVersion(worker: ServiceWorker | null): Promise<string> {
  if (!worker) return Promise.resolve('none')
  return new Promise(resolve => {
    const channel = new MessageChannel()
    const timeout = window.setTimeout(() => { channel.port1.close(); resolve('unknown') }, 1500)
    channel.port1.onmessage = event => {
      window.clearTimeout(timeout); channel.port1.close()
      const data = event.data as { build?: string; cache?: string }
      resolve(data.build ? `${data.build} (${data.cache ?? 'unknown cache'})` : 'unknown')
    }
    worker.postMessage('GET_VERSION', [channel.port2])
  })
}

export function PwaDiagnostics() {
  const [details, setDetails] = useState<Record<string, string>>({ running: __UNFOUND_BUILD_ID__ })
  const [checking, setChecking] = useState(false)
  async function refresh(check = false) {
    setChecking(true)
    try {
      const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
      let update = ''
      if (check && registration) {
        try { await registration.update(); update = 'Update check completed' }
        catch { update = 'Update check failed' }
      }
      const [worker, waiting, deployed] = await Promise.all([
        workerVersion(navigator.serviceWorker?.controller ?? null), workerVersion(registration?.waiting ?? null),
        fetch('/release.json', { cache: 'no-store' }).then(async r => {
          if (!r.ok || !r.headers.get('content-type')?.includes('json')) return 'unavailable'
          return String((await r.json() as { commit?: string }).commit ?? 'unavailable')
        }).catch(() => 'unavailable'),
      ])
      setDetails({ running: __UNFOUND_BUILD_ID__, deployed, controller: worker, waiting,
        display: window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone ? 'standalone' : 'browser',
        'install event': window.__unfoundInstall?.event ? 'retained' : window.__unfoundInstall?.offered ? 'previously offered' : 'not offered',
        ...(update ? { update } : {}) })
    } catch { setDetails(d => ({ ...d, diagnostics: 'Unavailable' })) }
    finally { setChecking(false) }
  }
  useEffect(() => {
    let active = true
    const update = () => { if (active) void refresh() }
    void Promise.resolve().then(update)
    window.addEventListener('unfound-install-change', update)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', update)
      void navigator.serviceWorker.ready.then(update)
    }
    return () => {
      active = false
      window.removeEventListener('unfound-install-change', update)
      if ('serviceWorker' in navigator) navigator.serviceWorker.removeEventListener('controllerchange', update)
    }
  }, [])
  return <aside className="pwa-diagnostics" aria-label="PWA diagnostics">
    <strong>Installation diagnostics</strong>
    <dl>{Object.entries(details).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
    <Button variant="secondary" disabled={checking} onClick={() => void refresh(true)}>Check for updates</Button>
  </aside>
}
