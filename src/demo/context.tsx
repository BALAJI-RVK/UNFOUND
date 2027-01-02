import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createDemoService, type Snapshot, type TreasureService } from './store'

type ViewData = Snapshot & {
  service: TreasureService; now: number; mode: 'demo' | 'live'
  campusName: string; canPublish: boolean; guest?: boolean; proximityChecked?: boolean; ownerLab?: boolean
}
const Context = createContext<ViewData | null>(null)
export function ViewProvider({ value, children }: { value: ViewData; children: ReactNode }) {
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export function DemoProvider({ children }: { children: ReactNode }) {
  const [service] = useState(createDemoService)
  const state = useSyncExternalStore(service.subscribe, service.getSnapshot)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  return <ViewProvider value={{ ...state, service, now, mode: 'demo', campusName: 'KL University', canPublish: true }}>{children}</ViewProvider>
}
export function useDemo() {
  const value = useContext(Context)
  if (!value) throw new Error('Application data provider is required')
  return value
}
