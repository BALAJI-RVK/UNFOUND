import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from '../../lib/validation.ts'
import { Archive, BookOpen, ChevronRight, LogOut, Shield, UserRound, Users } from 'lucide-react'
import { ActionLink, ErrorMessage, Screen } from '../../components/Screen'
import { Button, Field, Overlay } from '../../components/ui'
import { useDemo } from '../../demo/context'
import { useLive } from '../../services/live/LiveProvider'
import { useImageUpload } from '../../services/live/uploads'
import { PhotoPicker } from '../treasures/CreationFlow'
import { AccessForm, ConfirmAction, LiveOnboarding } from './Onboarding'
import { onboarding } from '../../services/onboarding'
import { InstallControl } from '../../pwa/PwaStatus'
import { LocationSettings } from '../../components/LocationSettings'
import { OwnerLabControls } from './OwnerLabControls'

const credentials = z.object({ email: z.email(), password: z.string().min(8) })
const passwordSchema = z.string().min(8, 'Use at least 8 characters.')
const message = (err: unknown) => err instanceof Error ? err.message : 'The request failed. Please retry.'

export function LiveAuth() {
  const { backend, session, member, authReady } = useLive(), navigate = useNavigate()
  const [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [request, setRequest] = useState(() => new URLSearchParams(window.location.search).get('request') === '1')
  if (session) return authReady ? <Navigate to={member ? '/explore' : '/membership'} replace /> : <p role="status">Restoring session…</p>
  if (request) return <main className="content-page auth-page"><div className="page-heading"><h1 className="wordmark">UNFOUND</h1></div>
    <h1>Request creator access</h1><p className="muted">An administrator will verify your details and share an activation invitation.</p>
    <AccessForm label="Submit request" submit={async fields => {
      await onboarding.request(fields)
      try { sessionStorage.setItem('unfound-request-submitted', '1') } catch { /* Storage is optional. */ }
    }} />
    <Button variant="ghost" onClick={() => setRequest(false)}>Back to sign in</Button></main>
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    setError(''); setBusy(true)
    try {
      if (!credentials.safeParse({ email: email.trim(), password }).success) throw new Error('Enter a valid email and password.')
      await backend.auth.login(email.trim(), password)
      setPassword(''); navigate('/explore', { replace: true })
    } catch { setError('Sign in failed. Check your details and connection.') }
    finally { setBusy(false) }
  }
  return <main className="content-page auth-page"><div className="page-heading"><h1 className="wordmark">UNFOUND</h1></div>
    <h1>Sign in to UNFOUND</h1>
    <p className="muted">Creator access is by invitation. For recovery, contact your administrator.</p>
    <form className="form-stack" onSubmit={submit}>
      <Field label="Email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
      <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />
      <ErrorMessage>{error}</ErrorMessage>
      <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}</Button>
      <Button variant="ghost" onClick={() => setRequest(true)}>Request creator access</Button>
    </form>
  </main>
}

export function AuthCallback() {
  const { backend } = useLive(), navigate = useNavigate()
  const [url] = useState(() => new URL(location.href)), started = useRef(false)
  const [ready, setReady] = useState(false), [error, setError] = useState('')
  const [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    backend.auth.completeCallback(url, location.origin).then(() => setReady(true))
      .catch(() => setError('This invitation or recovery link is invalid or expired. Request a new link.'))
  }, [backend, url])
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    if (!passwordSchema.safeParse(password).success || password !== confirm) { setError('Use at least 8 characters and matching passwords.'); return }
    setBusy(true); setError('')
    try { await backend.auth.setPassword(password); setPassword(''); setConfirm(''); navigate('/explore', { replace: true }) }
    catch { setError('Password could not be updated. Try again.') }
    finally { setBusy(false) }
  }
  return <Screen title="Account access" back="/auth">
    {ready ? <form className="form-stack" onSubmit={submit}><h1>Set your password</h1>
      <Field label="New password" type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} required />
      <Field label="Confirm password" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required />
      <ErrorMessage>{error}</ErrorMessage><Button type="submit" disabled={busy}>Save password</Button>
    </form> : <><ErrorMessage>{error}</ErrorMessage>{!error && <p role="status">Verifying link…</p>}
      {error && <ActionLink to="/auth">Return to sign in</ActionLink>}</>}
  </Screen>
}

export function Membership() {
  const live = useLive(), navigate = useNavigate(), { state } = useLocation()
  const [selected, setSelected] = useState(''), [error, setError] = useState('')
  const [student, setStudent] = useState(''), [busy, setBusy] = useState(false)
  const campus = selected || live.campus?.id || live.campuses[0]?.id || ''
  const status = useQuery({ queryKey: ['my-creator-access', live.session?.user.id, campus],
    queryFn: () => onboarding.myAccess(campus), enabled: !!campus && !!live.session, staleTime: 0 })
  async function logout() {
    await live.backend.auth.logout(); navigate('/auth', { replace: true })
  }
  if (live.member && typeof state?.returnTo === 'string' && /^\/(?!\/)/.test(state.returnTo)) {
    return <Navigate to={state.returnTo} replace />
  }
  return <Screen title="Campus membership" back="/auth"><h1>{live.member ? 'Campus access' : 'Verify campus membership'}</h1>
    <p className="muted">{live.member ? 'Your selected campus is verified.' : ({
      not_requested: 'Request creator access with your university student ID.',
      pending: 'Your request is awaiting administrator approval.',
      additional_required: 'Additional verification is required. Contact your campus administrator.',
      approved: 'Your request has been approved.',
      rejected: 'Your request was rejected. Contact your campus administrator.',
      suspended: 'Campus access is suspended. Contact your campus administrator.',
    }[status.data ?? 'not_requested'])}</p>
    <div className="form-stack"><label className="field">Campus<select value={campus} onChange={e => setSelected(e.target.value)}>
      {live.campuses.map(c => <option key={c.id} value={c.id}>{c.name} · {c.university_name}</option>)}
    </select></label>
      <Button variant="secondary" disabled={!campus} onClick={() => { live.selectCampus(campus); navigate('/membership', { replace: true }) }}>Select campus</Button>
      {!live.member && status.data === 'not_requested' && <form className="form-stack" onSubmit={e => {
        e.preventDefault(); setBusy(true); setError('')
        void onboarding.requestCreator(campus, student).then(() => status.refetch())
          .catch(() => setError('Request could not be submitted. Check your student ID.')).finally(() => setBusy(false))
      }}>
        <Field label="University student ID" value={student} minLength={3} maxLength={40} required
          onChange={e => setStudent(e.target.value)} />
        <small className="muted">University email and name come from your confirmed account.</small>
        <Button type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Request creator access'}</Button>
      </form>}
      {status.error && <ErrorMessage>Unable to check request status. Select the campus to retry.</ErrorMessage>}
      {live.member && <ActionLink to="/explore">Continue to explore</ActionLink>}
      <ErrorMessage>{error}</ErrorMessage><Button variant="ghost" onClick={() => void logout().catch(() => setError('Sign out failed. Try again.'))}>Sign out</Button>
    </div>
  </Screen>
}

export function LiveProfile() {
  const imageUpload = useImageUpload()
  const live = useLive(), { account } = useDemo(), navigate = useNavigate(), query = useQueryClient()
  const [name, setName] = useState(account?.name ?? ''), [avatar, setAvatar] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(0), [error, setError] = useState(''), [notice, setNotice] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault(); if (busy || !account || !live.session) return
    if (!z.string().trim().min(1).max(80).safeParse(name).success) { setError('Enter a name up to 80 characters.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      await live.backend.profile.updateName(account.id, name.trim())
      if (avatar) {
        const id = await imageUpload.upload('avatars', avatar, live.session, setProgress)
        await live.backend.profile.setAvatar(id); setAvatar('')
      }
      await live.refresh(); setNotice('Profile saved.'); setEditing(false)
    } catch (err) { setError(message(err)) } finally { setBusy(false) }
  }
  async function logout() {
    try { await live.backend.auth.logout(); query.clear(); navigate('/auth', { replace: true }) }
    catch { setError('Sign out failed. Check your connection and retry.') }
  }
  return <main className="content-page profile-page settings-page"><h1>Profile</h1>
    <div className="profile-hero"><PhotoPicker label="Change profile photograph" value={avatar} avatar={live.avatar ?? ''}
      onChange={setAvatar} maxBytes={30000} />
      <div><h2>{account?.name}</h2><p>{live.campus?.name}</p><small className="membership-label">{live.admin ? 'Administrator' : 'Verified student'}</small></div></div>
    <div className="profile-stats"><div><strong>{live.stats.created}</strong><span>Hidden</span></div>
      <div><strong>{live.stats.discovered}</strong><span>Discovered</span></div></div>
    {(editing || avatar) && <form className="form-stack profile-edit" onSubmit={save}>
      {editing && <Field label="Display name" value={name} maxLength={80} onChange={e => setName(e.target.value)} required />}
      <ErrorMessage>{error}</ErrorMessage>{notice && <p role="status">{notice}</p>}
      <Button type="submit" disabled={busy}>{busy ? `Saving… ${progress}%` : 'Save profile'}</Button>
      <Button variant="ghost" disabled={busy} onClick={() => { setEditing(false); setAvatar(''); setName(account?.name ?? '') }}>Cancel</Button>
      {imageUpload.uploading && <><p role="status">{imageUpload.retryMessage || 'Uploading photograph…'}</p>
        <Button variant="secondary" onClick={imageUpload.cancel}>Cancel upload</Button></>}
    </form>}
    {!editing && !avatar && notice && <p role="status">{notice}</p>}
    <section className="settings-group"><h2>Account</h2>
      <button className="settings-row" onClick={() => { setEditing(true); setNotice('') }}><UserRound size={20} /> Edit profile <ChevronRight size={18} /></button>
      <Link className="settings-row" to="/membership"><Users size={20} /> Campus membership <ChevronRight size={18} /></Link>
      <Overlay title="Privacy and security" trigger={<button className="settings-row"><Shield size={20} /> Privacy and security <ChevronRight size={18} /></button>}>
        <p>Location is used for campus proximity. You can disable it in Preferences. Private hiding coordinates and discovery codes are protected by server authorization.</p>
      </Overlay>
    </section>
    <section className="settings-group"><h2>Activity</h2>
      <Link className="settings-row" to="/my-treasures"><BookOpen size={20} /> My treasures <ChevronRight size={18} /></Link>
      <Link className="settings-row" to="/archive?mine=1"><Archive size={20} /> My discoveries <ChevronRight size={18} /></Link>
      <Link className="settings-row" to="/archive"><Archive size={20} /> Archive <ChevronRight size={18} /></Link>
    </section>
    <section className="settings-group"><h2>Preferences</h2><LocationSettings /><InstallControl /></section>
    <OwnerLabControls />
    {live.admin && <section className="settings-group"><h2>Administration</h2>
      {([['requests', 'Membership requests'], ['invite', 'Creator invitations'], ['students', 'Student management'], ['reports', 'Moderation']] as const).map(([tab, label]) =>
        <Link className="settings-row" key={tab} to={'/moderation?tab=' + tab}><Shield size={20} /> {label} <ChevronRight size={18} /></Link>)}
    </section>}
    <button className="row-link" onClick={() => void logout()}><LogOut size={18} /> Sign out</button>
  </main>
}

export function LiveModeration() {
  const live = useLive(), { search } = useLocation()
  const requestedTab = new URLSearchParams(search).get('tab')
  const [tab, setTab] = useState<'reports' | 'onboarding' | 'places'>(requestedTab && requestedTab !== 'reports' ? 'onboarding' : 'reports')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState('')
  const uid = live.session?.user.id, campus = live.campus?.id
  const reports = useQuery({ queryKey: ['live', uid, 'reports', campus],
    queryFn: () => live.backend.moderation.queue(campus!), enabled: !!campus && live.admin && tab === 'reports' })
  async function act(fn: () => Promise<unknown>) {
    if (busy) return
    setBusy(true); setError('')
    try { await fn(); await live.refresh(); setNotice('Report updated.') } catch { setError('Review failed. Check your access and retry.') } finally { setBusy(false) }
  }
  if (!live.admin || !campus) return <Screen title="Moderation" back="/profile"><p role="alert">Administrator access required.</p></Screen>
  return <Screen title="Moderation" back="/profile"><div className="chips">
    <Button variant={tab === 'reports' ? 'primary' : 'secondary'} onClick={() => setTab('reports')}>Reports</Button>
    <Button variant={tab === 'onboarding' ? 'primary' : 'secondary'} onClick={() => setTab('onboarding')}>Student access</Button>
    <Button variant={tab === 'places' ? 'primary' : 'secondary'} onClick={() => setTab('places')}>Indoor locations</Button></div>
    {tab === 'places' ? <IndoorReview campus={campus} /> : tab === 'onboarding' && uid && live.session ? <LiveOnboarding campus={campus} user={uid} jwt={live.session.access_token}
      initialTab={requestedTab === 'invite' || requestedTab === 'students' ? requestedTab : 'requests'} /> : <>
    <ErrorMessage>{error}</ErrorMessage>
    {notice && <p role="status">{notice}</p>}
    {reports.isPending && <p role="status">Loading review queue…</p>}
    {reports.error && <><ErrorMessage>Unable to load the queue.</ErrorMessage><Button variant="secondary" onClick={() => void reports.refetch()}>Retry</Button></>}
    {reports.data?.filter(r => r.status === 'open').map(r => <article className="outlined management-card" key={r.id}>
      <strong>{r.reason}</strong><p>{r.details || 'No additional details.'}</p>
      <Link to={`/treasures/${r.treasure_id}`}>View listing</Link>
      <div className="chips"><Button variant="secondary" disabled={busy} onClick={() => void act(() => live.backend.moderation.resolve(r.id, 'dismissed', 'Administrator review'))}>Dismiss</Button>
        <ConfirmAction label="Remove listing" title="Remove listing?" description="This hides the listing from campus discovery."
        disabled={busy} action={async () => {
          await live.backend.moderation.resolve(r.id, 'removed', 'Administrator review'); await live.refresh(); setNotice('Listing removed.')
        }} />
      </div>
    </article>)}
    {!reports.isPending && !reports.error && (reports.data?.filter(x => x.status === 'open').length ?? 0) === 0 &&
      <p role="status">No pending items.</p>}
    </>}
  </Screen>
}

function IndoorReview({ campus }: { campus: string }) {
  const live = useLive(), [error, setError] = useState('')
  const queue = useQuery({ queryKey: ['live', live.session?.user.id, 'indoor-review', campus],
    queryFn: () => live.backend.moderation.placeQueue(campus) })
  async function review(id: string, approve: boolean) {
    try { await live.backend.moderation.reviewPlace(id, approve); await live.refresh(); await queue.refetch() }
    catch { setError('Review failed. Try again.') }
  }
  return <section><h2>Indoor location requests</h2><p className="muted">Verify the building and level independently before approval. Map positions require separate verification.</p>
    {queue.isPending && <p role="status">Loading requests…</p>}{queue.error && <ErrorMessage>Unable to load requests.</ErrorMessage>}
    {queue.data?.map(r => <article className="outlined management-card" key={r.id}><strong>{r.building}</strong><p>{r.floor}</p>
      <div className="chips">{[true, false].map(approve => <ConfirmAction key={String(approve)} label={approve ? 'Approve location' : 'Reject location'}
        title={approve ? 'Approve verified location?' : 'Reject location?'} description="Confirm this review decision."
        action={() => review(r.id, approve)} />)}</div></article>)}
    {queue.isSuccess && !queue.data.length && <p>No pending location requests.</p>}<ErrorMessage>{error}</ErrorMessage>
    <BuildingLocationReview campus={campus} /></section>
}

function BuildingLocationReview({ campus }: { campus: string }) {
  const live = useLive(), [building, setBuilding] = useState(''), [lon, setLon] = useState(''), [lat, setLat] = useState('')
  const [source, setSource] = useState(''), [verified, setVerified] = useState(false), [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!verified || !building || !lon.trim() || !lat.trim() || busy) return
    const x = Number(lon), y = Number(lat)
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 180 || Math.abs(y) > 90) {
      setMessage('Enter valid longitude and latitude.'); return
    }
    setBusy(true); setMessage('')
    try {
      await live.backend.moderation.associateBuilding(campus, building, x, y, source)
      await live.refresh(); setVerified(false); setMessage('Verified building position saved.')
    } catch { setMessage('Position could not be saved. Check authorization and the approved campus boundary.') }
    finally { setBusy(false) }
  }
  return <form className="form-stack" onSubmit={save}><h3>Associate a verified map position</h3>
    <p className="muted">Placement approval and map verification are separate. Use independently verified coordinates for an approved building.</p>
    <label className="field">Approved building<select value={building} onChange={e => setBuilding(e.target.value)} required>
      <option value="">Select building</option>{live.names.buildings.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    <Field label="Longitude" type="number" step="any" value={lon} onChange={e => setLon(e.target.value)} required />
    <Field label="Latitude" type="number" step="any" value={lat} onChange={e => setLat(e.target.value)} required />
    <Field label="Verification source" value={source} minLength={3} maxLength={500} onChange={e => setSource(e.target.value)} required />
    <label className="check-row"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} /> I independently verified this building position</label>
    <Button type="submit" variant="secondary" disabled={!verified || busy}>Save verified position</Button>
    {message && <p role="status">{message}</p>}
  </form>
}
