import { createContext, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from '../../lib/validation.ts'
import { Shell } from '../../components/Shell'
import { ActionLink, ErrorMessage, Screen } from '../../components/Screen'
import { Button } from '../../components/ui'
import { ViewProvider, useDemo } from '../../demo/context'
import type { TreasureService } from '../../demo/store'
import { Explore } from '../explore/Explore'
import { Details, ArtworkRow } from '../treasures/Details'
import { currentPosition, guestRequest, openGuest, type GuestSession } from '../../services/access-gateway'
import { cardToTreasure, parseCards } from '../../services/live/models'
import { useGeolocation, type LocationFix } from '../../geo/location'
import { distance } from '../../geo/geometry'
import { InstallControl } from '../../pwa/PwaStatus'
import { LocationSettings } from '../../components/LocationSettings'
import { DiscoveryCodeInput } from '../discovery/DiscoveryCode'
import { normalizeDiscoveryCode, validDiscoveryCode } from '../discovery/code'

const campus = import.meta.env.VITE_UNFOUND_CAMPUS_ID || '10000000-0000-4000-8000-000000000002'
const unavailable = () => { throw new Error('This action requires a creator account.') }
const disabled: TreasureService = { getSnapshot: unavailable, subscribe: unavailable, signIn: unavailable, signOut: unavailable,
  publish: unavailable, update: unavailable, setStatus: unavailable, claim: unavailable, report: unavailable,
  moderate: unavailable, setCredit: unavailable, reset: unavailable }
type GuestContext = { session: GuestSession; refresh: () => Promise<void>; renew: () => Promise<void>; close: () => Promise<void> }
const Context = createContext<GuestContext | null>(null)
function useGuest() {
  const value = useContext(Context)
  if (!value) throw new Error('Guest session required')
  return value
}
const errorText = (e: unknown) => e instanceof Error ? e.message : 'The request failed. Try again.'
function requestSubmitted() { try { return sessionStorage.getItem('unfound-request-submitted') === '1' } catch { return false } }

export function GuestExperience() {
  const query = useQueryClient()
  const [session, setSession] = useState<GuestSession | null>(null)
  const [now, setNow] = useState(Date.now)
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const location = useGeolocation()
  const lastAttempt = useRef<LocationFix | null>(null)
  const inFlight = useRef(false)
  const generation = useRef(0)
  const lastCheck = useRef<LocationFix | null>(null)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  const renew = useCallback(async (known?: LocationFix) => {
    if (inFlight.current) return
    inFlight.current = true
    const current = generation.current
    setBusy(true); setMessage('')
    try {
      const fix = known ? { coords: { longitude: known.position[0], latitude: known.position[1], accuracy: known.accuracy },
        timestamp: known.timestamp } : await currentPosition()
      lastAttempt.current = { position: [fix.coords.longitude, fix.coords.latitude], accuracy: fix.coords.accuracy, timestamp: fix.timestamp }
      const result = await openGuest(campus, fix, session ?? undefined)
      if (current !== generation.current) {
        if ('session' in result && result.session) {
          try { await guestRequest(result.session, 'close') } catch { /* The session will expire. */ }
        }
        return
      }
      if (!('session' in result) || !result.session) {
        if (session) {
          query.removeQueries({ queryKey: ['guest', session.cacheId] }); setSession(null)
          void guestRequest(session, 'close').catch(() => { /* Expiration still bounds the session. */ })
        }
        lastCheck.current = null
        setMessage(result.eligibility === 'outside' ? 'You appear to be outside the approved campus area.' :
          'Campus proximity is uncertain or the boundary is not approved. Try again when location is clearer.')
        return
      }
      if (session) query.removeQueries({ queryKey: ['guest', session.cacheId] })
      lastCheck.current = { position: [fix.coords.longitude, fix.coords.latitude], accuracy: fix.coords.accuracy, timestamp: fix.timestamp }
      setSession(result.session)
    } catch (e) {
      if (session) { query.removeQueries({ queryKey: ['guest', session.cacheId] }); setSession(null) }
      setMessage(errorText(e))
    } finally { inFlight.current = false; setBusy(false) }
  }, [session, query])
  useEffect(() => {
    if (!/permission denied|unavailable|timed out|monitoring stopped|requires a secure/i.test(location.message) ||
      (!session && !inFlight.current)) return
    generation.current++
    if (session) {
      void guestRequest(session, 'close').catch(() => {})
      query.removeQueries({ queryKey: ['guest', session.cacheId] })
      queueMicrotask(() => setSession(null))
    }
    lastAttempt.current = null
  }, [location.message, session, query])
  useEffect(() => {
    const fix = location.fix, previous = lastAttempt.current
    if (session || !fix || location.mode !== 'device') return
    const elapsed = previous ? fix.timestamp - previous.timestamp : 0
    if (!previous || elapsed >= 60_000 && (elapsed >= 300_000 || distance(fix.position, previous.position) >= 25))
      void renew(fix)
  }, [session, location.fix, location.mode, renew])
  useEffect(() => {
    const fix = location.fix, previous = lastCheck.current
    if (!session || !fix || !previous || location.mode !== 'device' || Date.now() - fix.timestamp > 30_000) return
    const elapsed = fix.timestamp - previous.timestamp
    if (elapsed >= 60_000 && (elapsed >= 300_000 || distance(fix.position, previous.position) >= 100 || fix.accuracy > 100))
      void renew(fix)
  }, [session, location.fix, location.mode, renew])
  async function close() {
    if (session) {
      try { await guestRequest(session, 'close') } catch { /* Local removal still ends this session. */ }
      query.removeQueries({ queryKey: ['guest', session.cacheId] })
    }
    setSession(null); setMessage('')
  }
  useEffect(() => {
    if (!session) return
    const timer = window.setTimeout(() => {
      query.removeQueries({ queryKey: ['guest', session.cacheId] })
      setSession(null); setMessage('Guest session expired. Check your location again.')
    }, Math.max(0, Date.parse(session.expires) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [session, query])
  const cards = useQuery({ queryKey: ['guest', session?.cacheId, 'list'], enabled: !!session, retry: false,
    queryFn: async () => {
      const data = z.object({ cards: z.array(z.unknown()) }).parse(await guestRequest(session!, 'list'))
      return parseCards(data.cards)
    }, staleTime: 15_000, refetchInterval: 15_000 })
  const ids = cards.data ?? []
  const images = useQueries({ queries: ids.filter(c => c.photo_id).map(c => ({
    queryKey: ['guest', session?.cacheId, 'image', c.id], enabled: !!session, retry: false, staleTime: 40_000, refetchInterval: 45_000,
    queryFn: async () => z.object({ url: z.string().url() }).parse(await guestRequest(session!, 'image', { id: c.id })).url,
  })) })
  const photoUrls = new Map(ids.filter(c => c.photo_id).map((c, i) => [c.id, images[i]?.data]))
  const names = {
    buildings: ids.filter(c => c.building_id && c.building_name).map(c => ({ id: c.building_id!, name: c.building_name! })),
    floors: ids.filter(c => c.floor_id && c.floor_label && c.building_id).map(c => ({
      id: c.floor_id!, building_id: c.building_id!, label: c.floor_label!,
    })),
  }
  const treasures = ids.map(c => cardToTreasure(c, 'guest', names, photoUrls.get(c.id)))
  const gate = <aside className="location-gate" aria-label="Campus access">
    <div><strong>Explore on campus</strong>
      <p className="muted">Check proximity to see treasures. GPS does not verify student identity.</p>
      {(message || location.message) && <p role="status">{message || location.message}</p>}</div>
    <div className="chips"><Button disabled={busy} onClick={() => {
      if (!location.fix && location.mode === 'off') location.startDevice()
      else void renew()
    }}>{busy ? 'Checking location…' : location.fix ? 'Check campus proximity' : 'Enable location'}</Button>
    <Link className="row-link" to="/auth">Creator sign in</Link></div></aside>
  const guarded = (children: ReactNode) => !session ? gate : cards.isPending
    ? <p role="status">Loading treasures…</p> : cards.error
      ? <main className="content-page"><ErrorMessage>Unable to load campus treasures.</ErrorMessage>
        <Button onClick={() => void cards.refetch()}>Retry</Button></main> : children
  const content = <Routes><Route element={<Shell guest />}>
    <Route index element={<Navigate to="/explore" replace />} />
    <Route path="explore" element={session ? guarded(<Explore />) : <Explore accessNotice={gate} />} />
    <Route path="explore/list" element={session ? guarded(<Explore list />) : <Explore list accessNotice={gate} />} />
    <Route path="treasures/:id" element={guarded(<Details reportContent={<GuestReport />} />)} />
    <Route path="claim/:id" element={guarded(<GuestClaim />)} />
    <Route path="discovery/success" element={<GuestSuccess />} />
    <Route path="hide/*" element={<Screen title="Creator access"><h1>Hide a treasure</h1>
      <p>Publishing requires a verified university identity and administrator-approved membership.</p>
      <ActionLink to="/auth?request=1">Request creator access</ActionLink><ActionLink to="/auth">Creator sign in</ActionLink></Screen>} />
    <Route path="profile" element={<main className="content-page settings-page"><h1>Guest profile</h1>
      <p>Guest discoveries may be lost when this page is reloaded. Creator accounts are separate.</p>
      <section className="settings-group"><h2>Creator access</h2>
        {requestSubmitted() && <p role="status" className="muted">A request was submitted in this browser session. Contact an administrator for its review status.</p>}
        <Link className="settings-row" to="/auth?request=1">Request creator access</Link>
      </section>
      <section className="settings-group"><h2>Preferences</h2><LocationSettings /><InstallControl /></section>
      {session && <Button variant="secondary" onClick={() => void close()}>End guest session</Button>}
      <ErrorMessage>{message}</ErrorMessage><Link className="row-link" to="/auth">Creator sign in</Link></main>} />
    <Route path="archive" element={guarded(<GuestArchive />)} />
    <Route path="*" element={<Navigate to="/explore" replace />} />
  </Route></Routes>
  return <ViewProvider value={{ account: { id: 'guest', name: 'Guest', handle: '', role: 'student' },
    treasures, claims: [], reports: [], credit: true, service: disabled, now, mode: 'live',
    campusName: 'Campus', canPublish: false, guest: true, proximityChecked: !!session }}>
    {session ? <Context.Provider value={{ session, refresh: async () => {
      await cards.refetch(); await query.invalidateQueries({ queryKey: ['guest', session.cacheId, 'history'] })
    }, renew, close }}>{content}</Context.Provider> : content}
  </ViewProvider>
}

function GuestClaim() {
  const { id } = useParams(), { treasures } = useDemo(), guest = useGuest(), navigate = useNavigate()
  const t = treasures.find(x => x.id === id)
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!id || !t || busy) return
    if (!validDiscoveryCode(code)) { setError('Enter the 32-character code from the treasure. Spaces and hyphens are allowed.'); return }
    setBusy(true); setError('')
    try {
      const result = z.object({ ok: z.literal(true), status: z.enum(['pending', 'confirmed']) }).parse(
        await guestRequest(guest.session, 'claim', { id, code: normalizeDiscoveryCode(code) }))
      setCode('')
      navigate('/discovery/success', { state: { status: result.status } }); await guest.refresh()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  if (!t) return <Screen title="Claim treasure"><p>Treasure unavailable.</p></Screen>
  return <Screen title="Claim treasure" back={'/treasures/' + id} action={<Button type="submit" form="guest-claim" disabled={busy}>
    {busy ? 'Verifying…' : 'Verify & claim'}</Button>}>
    <ArtworkRow treasure={t} /><form id="guest-claim" className="form-stack" onSubmit={submit}>
      <DiscoveryCodeInput value={code} onChange={setCode} />
      {t.requiresConfirmation && <p className="muted">The creator will review your claim before it is confirmed.</p>}
      <ErrorMessage>{error}</ErrorMessage></form></Screen>
}
function GuestReport() {
  const { id } = useParams(), guest = useGuest()
  const [reason, setReason] = useState('safety'), [details, setDetails] = useState('')
  const [error, setError] = useState(''), [done, setDone] = useState(false), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!id || busy) return
    setBusy(true); setError('')
    try { await guestRequest(guest.session, 'report', { id, reason, details }); setDone(true) }
    catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  if (done) return <p role="status">Report submitted for review.</p>
  return <form className="form-stack" onSubmit={submit}><label className="field">Reason
    <select value={reason} onChange={e => setReason(e.target.value)}>{['safety','missing','privacy','abuse','other'].map(r =>
      <option key={r} value={r}>{r}</option>)}</select></label>
    <label className="field">Details (optional)<textarea maxLength={500} value={details} onChange={e => setDetails(e.target.value)} /></label>
    <ErrorMessage>{error}</ErrorMessage><Button type="submit" disabled={busy}>Submit report</Button></form>
}
function GuestSuccess() {
  const { state } = useLocation()
  return <Screen title="Discovery recorded"><h1>Discovery recorded.</h1>
    <p role="status">{state?.status === 'pending' ? 'Your claim is awaiting creator confirmation.' : 'Your claim was confirmed.'}</p>
    <ActionLink to="/archive">View guest history</ActionLink><ActionLink to="/explore">Return to explore</ActionLink></Screen>
}
function GuestArchive() {
  const guest = useGuest()
  const history = useQuery({ queryKey: ['guest', guest.session.cacheId, 'history'], refetchInterval: 15_000,
    queryFn: async () => z.object({ history: z.array(z.object({ id: z.string().uuid(), title: z.string(),
      status: z.enum(['pending', 'confirmed', 'rejected']) })) }).parse(await guestRequest(guest.session, 'history')).history })
  return <Screen title="Guest history"><p className="muted">History is available during this guest session.</p>
    {history.isPending && <p role="status">Loading discoveries…</p>}
    {history.error && <><ErrorMessage>Unable to load discoveries.</ErrorMessage><Button onClick={() => void history.refetch()}>Retry</Button></>}
    {history.data?.map(d => <p key={d.id}><strong>{d.title}</strong> · {d.status === 'pending' ? 'Discovery awaiting confirmation' :
      d.status === 'confirmed' ? 'Discovered' : 'Claim rejected'}</p>)}
    {history.data?.length === 0 && <p>No discoveries in this session.</p>}<ActionLink to="/explore">Return to explore</ActionLink></Screen>
}
