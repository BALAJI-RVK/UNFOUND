import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { simulatedPosition } from './campus'
import { type LngLat, validPosition } from './geometry'

export type LocationFix = { position: LngLat; accuracy: number }
type LocationState = {
  mode: 'simulated' | 'device' | 'off'; fix: LocationFix | null; message: string
  startDevice: () => void; simulate: () => void; stop: () => void
}
const Context = createContext<LocationState | null>(null)
const demoFix = (): LocationFix => ({ position: [...simulatedPosition], accuracy: 18 })
export function LocationProvider({ children, demo = true }: { children: ReactNode; demo?: boolean }) {
  const { pathname } = useLocation()
  const [sessionPath, setSessionPath] = useState(pathname)
  const [mode, setMode] = useState<LocationState['mode']>(demo ? 'simulated' : 'off')
  const [fix, setFix] = useState<LocationFix | null>(() => demo ? demoFix() : null)
  const [message, setMessage] = useState('')
  // Reset visible state on navigation while preserving the application subtree.
  if (sessionPath !== pathname) {
    setSessionPath(pathname); setMode(demo ? 'simulated' : 'off'); setFix(demo ? demoFix() : null); setMessage('')
  }
  const watch = useRef<number | null>(null)
  const generation = useRef(0)
  const clear = useCallback(() => {
    generation.current++
    if (watch.current !== null && navigator.geolocation) navigator.geolocation.clearWatch(watch.current)
    watch.current = null
  }, [])
  const simulate = useCallback(() => { clear(); setMode('simulated'); setFix(demoFix()); setMessage('') }, [clear])
  const stop = useCallback(() => { clear(); setMode('off'); setFix(null); setMessage('Location monitoring stopped.') }, [clear])
  const startDevice = useCallback(() => {
    clear(); setMode('device'); setFix(null)
    if (!window.isSecureContext || !navigator.geolocation) {
      setMessage('Device location requires a secure context and browser support. Select an area manually.'); return
    }
    setMessage('Waiting for location permission and a fix…')
    const current = generation.current
    watch.current = navigator.geolocation.watchPosition(p => {
      if (generation.current !== current) return
      const position: LngLat = [p.coords.longitude, p.coords.latitude]
      if (!validPosition(position) || !Number.isFinite(p.coords.accuracy) || p.coords.accuracy < 0) return
      setFix({ position, accuracy: p.coords.accuracy }); setMessage('')
    }, error => {
      if (generation.current !== current) return
      setFix(null)
      setMessage(error.code === 1 ? 'Location permission denied. Select an area manually.' :
        error.code === 3 ? 'Location timed out. Try again or select an area manually.' : 'Location unavailable. Select an area manually.')
      if (error.code === 1) clear()
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
  }, [clear])
  useEffect(() => {
    // A route change ends the session, including map/list switches.
    return clear
  }, [pathname, clear])
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [stop])
  return <Context.Provider value={{ mode, fix, message, startDevice, simulate, stop }}>{children}</Context.Provider>
}
export function useGeolocation() {
  const value = useContext(Context)
  if (!value) throw new Error('LocationProvider is required')
  return value
}
