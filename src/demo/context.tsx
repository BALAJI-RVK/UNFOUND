import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createDemoService, type TreasureService } from './store'

const Context = createContext<TreasureService | null>(null)
export function DemoProvider({ children }: { children: ReactNode }) {
  const [service] = useState(createDemoService)
  return <Context.Provider value={service}>{children}</Context.Provider>
}
export function useDemo() {
  const service = useContext(Context)
  if (!service) throw new Error('DemoProvider is required')
  const state = useSyncExternalStore(service.subscribe, service.getSnapshot)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  return { ...state, service, now }
}
