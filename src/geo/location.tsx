import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { simulatedPosition } from './campus'
import { type LngLat, validPosition } from './geometry'

export type LocationFix = { position: LngLat; accuracy: number; timestamp: number }
type LocationState = {
  mode: 'simulated' | 'device' | 'off'; fix: LocationFix | null; message: string
  startDevice: () => void; simulate: () => void; stop: () => void; enabled: boolean; setEnabled: (enabled: boolean) => void
  setPaused: (paused: boolean) => void
}
const Context = createContext<LocationState | null>(null)
const demoFix = (): LocationFix => ({ position: [...simulatedPosition], accuracy: 18, timestamp: Date.now() })
function locationPreference() { try { return localStorage.getItem('unfound-location-enabled') !== 'false' } catch { return true } }
export function LocationProvider({ children, demo = true }: { children: ReactNode; demo?: boolean }) {
  const { pathname } = useLocation()
  const [sessionPath, setSessionPath] = useState(pathname)
  const [mode, setMode] = useState<LocationState['mode']>(demo ? 'simulated' : 'off')
  const [fix, setFix] = useState<LocationFix | null>(() => demo ? demoFix() : null)
  const [message, setMessage] = useState('')
  const [enabled, updateEnabled] = useState(locationPreference)
  const [paused, setPaused] = useState(false)
  // Reset visible state on navigation while preserving the application subtree.
  if (sessionPath !== pathname) {
    setSessionPath(pathname); setMode(demo ? 'simulated' : 'off'); setFix(demo ? demoFix() : null); setMessage('')
  }
  const watch = useRef<number | null>(null)
  const downgradeTimer = useRef<number | null>(null)
  const lastHigh = useRef(0)
  const generation = useRef(0)
  const requested = useRef(false)
  const clear = useCallback(() => {
    generation.current++
    if (downgradeTimer.current !== null) window.clearTimeout(downgradeTimer.current)
    downgradeTimer.current = null
    if (watch.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
  }, [])
  const simulate = useCallback(() => { clear(); setMode('simulated'); setFix(demoFix()); setMessage('') }, [clear])
  const stop = useCallback(() => { clear(); setMode('off'); setFix(null); setMessage('Location monitoring stopped.') }, [clear])
  const setEnabled = useCallback((value: boolean) => {
    try { localStorage.setItem('unfound-location-enabled', String(value)) } catch { /* Storage may be disabled. */ }
    updateEnabled(value)
    if (!value) stop()
  }, [stop])
  const startDevice = useCallback(() => {
    clear(); setMode('device'); setFix(null)
    if (!window.isSecureContext || !navigator.geolocation) {
      setMessage('Device location requires a secure context and browser support. Select an area manually.'); return
    }
    setMessage('Waiting for location permission and a fix…')
    function subscribe(high: boolean) {
    const current = generation.current
    watch.current = navigator.geolocation.watchPosition(p => {
      if (generation.current !== current) return
      const position: LngLat = [p.coords.longitude, p.coords.latitude]
      if (!validPosition(position) || !Number.isFinite(p.coords.accuracy) || p.coords.accuracy < 0) return
      setFix({ position, accuracy: p.coords.accuracy, timestamp: p.timestamp }); setMessage('')
      if (!high && p.coords.accuracy > 100 && Date.now() - lastHigh.current >= 300_000) {
        clear(); subscribe(true)
      }
    }, error => {
      if (generation.current !== current) return
      setFix(null)
      setMessage(error.code === 1 ? 'Location permission denied. Select an area manually.' :
        error.code === 3 ? 'Location timed out. Try again or select an area manually.' : 'Location unavailable. Select an area manually.')
      if (error.code === 1) clear()
    }, { enableHighAccuracy: high, timeout: high ? 15000 : 30000, maximumAge: high ? 0 : 30000 })
    if (high) {
      lastHigh.current = Date.now()
      downgradeTimer.current = window.setTimeout(() => {
        if (generation.current !== current) return
        clear(); subscribe(false)
      }, 30_000)
    }
    }
    subscribe(true)
  }, [clear])
  useEffect(() => {
    let cancelled = false
    const explore = pathname === '/explore' || pathname === '/explore/list' || pathname === '/'
    async function initialize() {
      if (demo || !enabled || paused || !explore || document.hidden || !window.isSecureContext || !navigator.geolocation) return
      try {
        const permission = await navigator.permissions?.query({ name: 'geolocation' })
        if (cancelled || document.hidden) return
        if (permission?.state === 'granted') startDevice()
        else if (permission?.state === 'prompt' && !requested.current) {
          requested.current = true
          startDevice()
        } else if (permission?.state === 'denied') setMessage('Location permission denied. You can browse the map or enable location in browser settings.')
        else if (!permission) setMessage('Enable location to check campus proximity.')
      } catch { if (!cancelled) setMessage('Enable location to check campus proximity.') }
    }
    function onVisibility() {
      if (document.hidden) stop()
      else void initialize()
    }
    void initialize()
    document.addEventListener('visibilitychange', onVisibility)
    return () => { cancelled = true; clear(); document.removeEventListener('visibilitychange', onVisibility) }
  }, [pathname, demo, enabled, paused, clear, startDevice, stop])
  return <Context.Provider value={{ mode: paused ? 'off' : mode, fix: paused ? null : fix, message: paused ? '' : message,
    startDevice, simulate, stop, enabled, setEnabled, setPaused }}>{children}</Context.Provider>
}
export function useGeolocation() {
  const value = useContext(Context)
  if (!value) throw new Error('LocationProvider is required')
  return value
}
