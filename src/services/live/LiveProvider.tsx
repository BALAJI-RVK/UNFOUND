import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { ViewProvider } from '../../demo/context'
import type { Snapshot, TreasureService } from '../../demo/store'
import { getSupabaseClient } from '../../lib/supabase'
import { createBackendServices } from '../backend'
import { accessSchema, cardToTreasure, parseCards, statsSchema, type LocationNames } from './models'
import { GuestExperience } from '../../features/live/GuestExperience'
import { useGeolocation } from '../../geo/location'
import { ownerLabId } from '../../geo/owner-lab'

type Backend = ReturnType<typeof createBackendServices>
type Campus = { id: string; name: string; university_name: string }
type LiveState = {
  backend: Backend; session: Session | null; campus: Campus | undefined; campuses: Campus[]
  selectCampus: (id: string) => void; names: LocationNames; admin: boolean; canPublish: boolean
  member: boolean; accessStatus: string | null; publishReason: string | undefined; avatar: string | undefined
  authReady: boolean; stats: { created: number; discovered: number }
  claimStatuses: Record<string, string>; hasMore: boolean; loadingMore: boolean; loadMore: () => void
  refresh: () => Promise<void>; publication: { id: string; code: string } | null
  setPublication: (value: { id: string; code: string } | null) => void
}
const LiveContext = createContext<LiveState | null>(null)
export function useLive() {
  const state = useContext(LiveContext)
  if (!state) throw new Error('Live provider is required')
  return state
}

const unavailable = () => { throw new Error('This action requires the live service.') }
const disabledService: TreasureService = {
  getSnapshot: unavailable, subscribe: unavailable, signIn: unavailable, signOut: unavailable,
  publish: unavailable, update: unavailable, setStatus: unavailable, claim: unavailable,
  report: unavailable, moderate: unavailable, setCredit: unavailable, reset: unavailable,
}
const emptyNames: LocationNames = { buildings: [], floors: [] }
const empty: Snapshot = { account: null, treasures: [], claims: [], reports: [], credit: true }
const campusPreference = (user: string) => `unfound.campus-mode.${user}`
function savedCampus(user: string) {
  try { return sessionStorage.getItem(campusPreference(user)) } catch { return null }
}

export function LiveProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => getSupabaseClient(), [])
  const backend = useMemo(() => client ? createBackendServices(client) : null, [client])
  if (!client || !backend) return <main className="content-page"><h1>Live configuration required</h1><p>Set the Supabase URL and publishable key, or select demo mode.</p></main>
  return <ConnectedProvider backend={backend}>{children}</ConnectedProvider>
}

function ConnectedProvider({ backend, children }: {
  backend: Backend; children: ReactNode
}) {
  const queryClient = useQueryClient(), { pathname, search } = useLocation()
  const { setPaused } = useGeolocation()
  const [session, setSession] = useState<Session | null>(null), [ready, setReady] = useState(false)
  const identity = useRef<string | null>(null)
  const previouslyMember = useRef(false)
  const [choice, setChoice] = useState<{ user: string; id: string } | null>(null)
  const [publication, setPublication] = useState<LiveState['publication']>(null)
  const [now, setNow] = useState(Date.now), [online, setOnline] = useState(navigator.onLine)
  const previousPath = useRef(pathname)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update); window.addEventListener('offline', update)
    return () => { window.clearInterval(timer); window.removeEventListener('online', update); window.removeEventListener('offline', update) }
  }, [])
  useEffect(() => {
    if (previousPath.current === '/publish-confirmation' && pathname !== '/publish-confirmation') setPublication(null)
    previousPath.current = pathname
  }, [pathname])
  useEffect(() => {
    const subscription = backend.auth.subscribe((_event, next) => {
      const id = next?.user.id ?? null
      if (identity.current !== id) {
        if (identity.current) {
          queryClient.clear()
          try { sessionStorage.removeItem(campusPreference(identity.current)) } catch { /* Storage unavailable. */ }
        }
        const saved = id ? savedCampus(id) : null
        setPublication(null); setChoice(id && saved ? { user: id, id: saved } : null)
        identity.current = id
      }
      setSession(next); setReady(true)
    })
    return () => subscription.unsubscribe()
  }, [backend, queryClient])
  const uid = session?.user.id
  const key = (part: string, ...extra: unknown[]) => ['live', uid, part, ...extra]
  const profile = useQuery({ queryKey: key('profile'), queryFn: backend.profile.get, enabled: !!uid })
  const memberships = useQuery({ queryKey: key('memberships'), queryFn: backend.memberships.mine, enabled: !!uid })
  const campuses = useQuery({ queryKey: key('campuses'), queryFn: backend.memberships.campuses, enabled: !!uid })
  const validMemberships = memberships.data?.filter(m => m.user_id === uid && m.status === 'verified' &&
    (!m.expires_at || Date.parse(m.expires_at) > now))
  const membership = validMemberships?.find(m => m.campus_id !== ownerLabId) ?? validMemberships?.[0]
  const campusId = choice && choice.user === uid && (!campuses.isSuccess || campuses.data?.some(c => c.id === choice.id))
    ? choice.id : membership?.campus_id ?? memberships.data?.[0]?.campus_id
  const campus = campuses.data?.find(c => c.id === campusId)
  useEffect(() => {
    setPaused(campusId === ownerLabId)
    return () => setPaused(false)
  }, [campusId, setPaused])
  const access = useQuery({
    queryKey: key('access', campusId), enabled: !!uid && !!campusId,
    queryFn: async () => accessSchema.parse(await backend.memberships.access(campusId!)),
    staleTime: 0, refetchInterval: 15_000, refetchOnWindowFocus: 'always',
  })
  const member = !access.isError && (access.data?.member ?? false)
  useEffect(() => {
    if (previouslyMember.current && !member && uid) {
      setPublication(null)
      const protectedKeys = new Set(['locations', 'explore', 'collection', 'detail', 'stats', 'image', 'reports', 'onboarding', 'review'])
      queryClient.removeQueries({ predicate: q => q.queryKey[0] === 'live' && q.queryKey[1] === uid
        && protectedKeys.has(String(q.queryKey[2])) })
    }
    previouslyMember.current = member
  }, [member, uid, queryClient])
  const publicRoute = pathname === '/auth' || pathname === '/auth/callback' || pathname === '/auth/activate'
  const membershipRoute = pathname === '/membership'
  const campusData = member && !publicRoute && !membershipRoute
  const locations = useQuery({
    queryKey: key('locations', campusId), enabled: campusData,
    refetchInterval: pathname.startsWith('/hide') ? 15_000 : false, refetchOnWindowFocus: 'always',
    queryFn: async () => {
      const [buildings, floors] = await Promise.all([backend.memberships.buildings(campusId!), backend.memberships.floors()])
      return { buildings, floors } as LocationNames
    },
  })
  const explore = useQuery({
    queryKey: key('explore', campusId), enabled: campusData,
    queryFn: async () => parseCards(await backend.treasures.list(campusId!)),
    refetchInterval: pathname.startsWith('/explore') ? 15_000 : false,
  })
  const scope = pathname === '/archive' ? (new URLSearchParams(search).get('mine') === '1' ? 'mine' : 'all')
    : pathname === '/my-treasures' ? 'owned' : null
  const collection = useInfiniteQuery({
    queryKey: key('collection', campusId, scope), enabled: campusData && !!scope,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => parseCards(await backend.treasures.page(campusId!, scope!, pageParam)),
    getNextPageParam: (last, pages) => last.length === 50 ? pages.length * 50 : undefined,
    refetchInterval: scope ? 15_000 : false,
  })
  const rawId = pathname.match(/^\/(?:treasures|claim)\/([^/]+)$/)?.[1] ??
    (pathname.startsWith('/hide') ? new URLSearchParams(search).get('edit') : null) ??
    (pathname === '/publish-confirmation' ? publication?.id : null)
  const detailId = rawId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawId) ? rawId : null
  const detail = useQuery({
    queryKey: key('detail', campusId, detailId), enabled: campusData && !!detailId,
    refetchInterval: detailId ? 15_000 : false,
    queryFn: async () => {
      const result = await backend.treasures.campusDetail(campusId!, detailId!)
      return result ? parseCards([result])[0] : null
    },
  })
  const stats = useQuery({
    queryKey: key('stats', campusId), enabled: campusData,
    queryFn: async () => statsSchema.parse(await backend.treasures.stats(campusId!)),
  })
  const pages = collection.data?.pages
  const cards = useMemo(() => [...new Map([...(explore.data ?? []), ...(pages ?? []).flat(),
    ...(detail.data ? [detail.data] : [])].map(c => [c.id, c])).values()], [pages, explore.data, detail.data])
  const imageIds = useMemo(() => {
    const visible = pathname.startsWith('/explore') || scope ? cards : detailId ? cards.filter(c => c.id === detailId) : []
    return [...new Set([...visible.map(c => c.photo_id), profile.data?.avatar_asset_id].filter((id): id is string => !!id))]
  }, [cards, pathname, scope, detailId, profile.data?.avatar_asset_id])
  const images = useQueries({ queries: imageIds.map(id => ({
    queryKey: key('image', id), queryFn: () => backend.images.access(id),
    staleTime: 35_000, gcTime: 60_000, refetchInterval: 40_000, retry: false,
  })) })
  const urls = new Map(imageIds.map((id, i) => [id, images[i]?.data?.url]))
  const names = locations.data ?? emptyNames
  const treasures = cards.map(c => cardToTreasure(c, uid ?? '', names, c.photo_id ? urls.get(c.photo_id) : undefined))
  const snapshot: Snapshot = {
    account: uid && profile.data ? {
      id: uid, name: profile.data.display_name, handle: '', role: access.data?.admin ? 'admin' : 'student',
    } : null,
    treasures, claims: cards.filter(c => c.claimed_by_me).map(c => ({
      treasureId: c.id, finderId: uid!, date: 0, proof: '',
    })), reports: [], credit: true,
  }
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: ['live', uid] }) }
  const live: LiveState = {
    backend, session, campus, campuses: campuses.data ?? [], names, admin: access.data?.admin ?? false,
    canPublish: access.data?.can_publish ?? false, member, accessStatus: access.data?.status ?? null,
    publishReason: access.data?.publish_reason,
    avatar: profile.data?.avatar_asset_id ? urls.get(profile.data.avatar_asset_id) : undefined,
    authReady: ready && (!uid || !!profile.data && memberships.isSuccess && campuses.isSuccess && (!campusId || access.isSuccess)),
    stats: stats.data ?? { created: 0, discovered: 0 },
    claimStatuses: Object.fromEntries(cards.filter(c => c.my_claim_status).map(c => [c.id, c.my_claim_status!])),
    hasMore: collection.hasNextPage, loadingMore: collection.isFetchingNextPage,
    loadMore: () => { void collection.fetchNextPage() },
    selectCampus: id => { if (uid) {
      setPublication(null); setChoice({ user: uid, id })
      try { sessionStorage.setItem(campusPreference(uid), id) } catch { /* Storage unavailable. */ }
    } },
    refresh, publication, setPublication,
  }
  const loading = !ready || !!uid && (!profile.data || !memberships.isSuccess || !campuses.isSuccess ||
    !!campusId && !access.isSuccess || campusData && (!locations.isSuccess || !explore.isSuccess ||
      !stats.isSuccess || !!scope && !collection.isSuccess || !!detailId && !detail.isSuccess))
  const error = profile.error || memberships.error || campuses.error || access.error ||
    (campusData && (locations.error || explore.error || stats.error || (scope && collection.error) || (detailId && detail.error)))
  let content = children
  if (!publicRoute) {
    if (error) content = <main className="content-page"><h1>Campus data unavailable</h1><p role="alert">Check your connection and try again.</p><button className="button button-secondary" onClick={() => void refresh()}>Retry</button></main>
    else if (loading && !online) content = <main className="content-page"><h1>Connection required</h1><p role="alert">Reconnect to load your campus.</p></main>
    else if (loading) content = <main className="content-page" role="status" aria-busy="true"><div className="skeleton" /><p>Loading your campus…</p></main>
    else if (!uid && ready && !membershipRoute) content = <GuestExperience />
    else if (!uid) content = <Navigate to="/auth" replace />
    else if (!member && !membershipRoute) content = <Navigate to="/membership" replace state={{ returnTo: pathname + search }} />
  }
  return <LiveContext.Provider value={live}>
    <ViewProvider value={{ ...empty, ...snapshot, service: disabledService, now, mode: 'live',
      campusName: campus?.name ?? 'Campus', canPublish: live.canPublish, ownerLab: campusId === ownerLabId }}>
      {!online && !publicRoute && <div className="offline-notice" role="status">Offline. Changes require a connection.</div>}
      {content}
    </ViewProvider>
  </LiveContext.Provider>
}
