import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { Shell } from '../../components/Shell'
import { ActionLink, ErrorMessage, Screen } from '../../components/Screen'
import { Button, Field } from '../../components/ui'
import { ViewProvider, useDemo } from '../../demo/context'
import type { TreasureService } from '../../demo/store'
import { Explore } from '../explore/Explore'
import { Details, ArtworkRow } from '../treasures/Details'
import { currentPosition, guestRequest, openGuest, type GuestSession } from '../../services/access-gateway'
import { cardToTreasure, parseCards } from '../../services/live/models'

const campus = import.meta.env.VITE_UNFOUND_CAMPUS_ID || '10000000-0000-4000-8000-000000000002'
const unavailable = () => { throw new Error('This action requires a creator account.') }
const disabled: TreasureService = { getSnapshot: unavailable, subscribe: unavailable, signIn: unavailable, signOut: unavailable,
  publish: unavailable, update: unavailable, setStatus: unavailable, claim: unavailable, report: unavailable,
  moderate: unavailable, setCredit: unavailable, reset: unavailable }
type Discovery = { id: string; title: string; status: 'pending' | 'confirmed' }
type GuestContext = { session: GuestSession; refresh: () => Promise<void>; discoveries: Discovery[];
  record: (d: Discovery) => void; renew: () => Promise<void>; close: () => Promise<void> }
const Context = createContext<GuestContext | null>(null)
function useGuest() {
  const value = useContext(Context)
  if (!value) throw new Error('Guest session required')
  return value
}
const errorText = (e: unknown) => e instanceof Error ? e.message : 'The request failed. Try again.'

export function GuestExperience() {
  const query = useQueryClient()
  const [session, setSession] = useState<GuestSession | null>(null)
  const [now, setNow] = useState(Date.now)
  const [discoveries, setDiscoveries] = useState<Discovery[]>([])
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  async function renew() {
    if (busy) return
    setBusy(true); setMessage('')
    try {
      const fix = await currentPosition()
      const result = await openGuest(campus, fix, session ?? undefined)
      if (!('session' in result) || !result.session) {
        setMessage(result.eligibility === 'outside' ? 'You appear to be outside the approved campus area.' :
          'Campus proximity is uncertain or the boundary is not approved. Try again when location is clearer.')
        return
      }
      if (session) query.removeQueries({ queryKey: ['guest', session.cacheId] })
      setSession(result.session)
    } catch (e) { setMessage(errorText(e)) } finally { setBusy(false) }
  }
  async function close() {
    if (session) {
      try { await guestRequest(session, 'close') } catch { /* Local removal still ends this session. */ }
      query.removeQueries({ queryKey: ['guest', session.cacheId] })
    }
    setSession(null); setDiscoveries([]); setMessage('')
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
    }, staleTime: 20_000 })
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
  const gate = <main className="content-page auth-page"><h1>Explore on campus</h1>
    <p className="muted">Check your location to open a short guest session. GPS indicates proximity, not student identity.</p>
    <Button disabled={busy} onClick={() => void renew()}>{busy ? 'Checking location…' : 'Check campus proximity'}</Button>
    <ErrorMessage>{message}</ErrorMessage><p className="muted">Guest discoveries can be lost when this page is reloaded.</p>
    <Link className="row-link" to="/auth">Creator or administrator sign in</Link></main>
  const guarded = (children: ReactNode) => !session ? gate : cards.isPending
    ? <p role="status">Loading treasures…</p> : cards.error
      ? <main className="content-page"><ErrorMessage>Unable to load campus treasures.</ErrorMessage>
        <Button onClick={() => void cards.refetch()}>Retry</Button></main> : children
  const content = <Routes><Route element={<Shell guest />}>
    <Route index element={<Navigate to="/explore" replace />} />
    <Route path="explore" element={guarded(<Explore />)} />
    <Route path="explore/list" element={guarded(<Explore list />)} />
    <Route path="treasures/:id" element={guarded(<Details reportContent={<GuestReport />} />)} />
    <Route path="claim/:id" element={guarded(<GuestClaim />)} />
    <Route path="discovery/success" element={<GuestSuccess />} />
    <Route path="hide/*" element={<Screen title="Creator access"><h1>Hide a treasure</h1>
      <p>Publishing requires an approved creator account.</p><ActionLink to="/auth">Sign in or request creator access</ActionLink></Screen>} />
    <Route path="profile" element={<main className="content-page"><h1>Guest session</h1>
      <p>Guest discoveries may be lost when this page is reloaded. Creator accounts are separate.</p>
      {session && <><Button disabled={busy} onClick={() => void renew()}>Renew with location</Button>
        <Button variant="secondary" onClick={() => void close()}>End guest session</Button></>}
      <ErrorMessage>{message}</ErrorMessage><Link className="row-link" to="/auth">Creator sign in</Link></main>} />
    <Route path="archive" element={guarded(<GuestArchive discoveries={discoveries} />)} />
    <Route path="*" element={<Navigate to="/explore" replace />} />
  </Route></Routes>
  return <ViewProvider value={{ account: { id: 'guest', name: 'Guest', handle: '', role: 'student' },
    treasures, claims: [], reports: [], credit: true, service: disabled, now, mode: 'live',
    campusName: 'Campus', canPublish: false, guest: true }}>
    {session ? <Context.Provider value={{ session, refresh: async () => { await cards.refetch() }, discoveries,
      record: d => setDiscoveries(old => [d, ...old.filter(x => x.id !== d.id)]), renew, close }}>{content}</Context.Provider> : content}
  </ViewProvider>
}

function GuestClaim() {
  const { id } = useParams(), { treasures } = useDemo(), guest = useGuest(), navigate = useNavigate()
  const t = treasures.find(x => x.id === id)
  const [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!id || !t || busy) return
    if (!/^[0-9a-f]{32}$/i.test(code.trim())) { setError('Enter the 32-character discovery code.'); return }
    setBusy(true); setError('')
    try {
      const result = z.object({ ok: z.literal(true), status: z.enum(['pending', 'confirmed']) }).parse(
        await guestRequest(guest.session, 'claim', { id, code: code.trim() }))
      guest.record({ id, title: t.title, status: result.status }); setCode('')
      navigate('/discovery/success', { state: { status: result.status } }); await guest.refresh()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  if (!t) return <Screen title="Claim treasure"><p>Treasure unavailable.</p></Screen>
  return <Screen title="Claim treasure" back={'/treasures/' + id} action={<Button type="submit" form="guest-claim" disabled={busy}>
    {busy ? 'Verifying…' : 'Verify & claim'}</Button>}>
    <ArtworkRow treasure={t} /><form id="guest-claim" className="form-stack" onSubmit={submit}>
      <Field label="Discovery code" type="password" autoComplete="off" value={code} onChange={e => setCode(e.target.value)} required />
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
function GuestArchive({ discoveries }: { discoveries: Discovery[] }) {
  return <Screen title="Guest history"><p className="muted">This history lasts for the current page session.</p>
    {discoveries.length ? discoveries.map(d => <p key={d.id}><strong>{d.title}</strong> · {d.status}</p>)
      : <p>No discoveries in this session.</p>}<ActionLink to="/explore">Return to explore</ActionLink></Screen>
}
