import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ArrowRight, LogOut, Shield } from 'lucide-react'
import { ActionLink, ErrorMessage, Screen } from '../../components/Screen'
import { Button, Field } from '../../components/ui'
import { useDemo } from '../../demo/context'
import { useLive } from '../../services/live/LiveProvider'
import { uploadWithProgress, imageBlob } from '../../services/live/uploads'
import { PhotoPicker } from '../treasures/CreationFlow'
import { AccessForm, ConfirmAction, LiveOnboarding } from './Onboarding'
import { onboarding } from '../../services/onboarding'

const credentials = z.object({ email: z.email(), password: z.string().min(8) })
const passwordSchema = z.string().min(8, 'Use at least 8 characters.')
const message = (err: unknown) => err instanceof Error ? err.message : 'The request failed. Please retry.'

export function LiveAuth() {
  const { backend, session, member, authReady } = useLive(), navigate = useNavigate()
  const [recover, setRecover] = useState(false), [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false)
  const [request, setRequest] = useState(() => new URLSearchParams(window.location.search).get('request') === '1')
  if (session && !recover) return authReady ? <Navigate to={member ? '/explore' : '/membership'} replace /> : <p role="status">Restoring session…</p>
  if (request) return <main className="content-page auth-page"><div className="page-heading"><h1 className="wordmark">UNFOUND</h1></div>
    <h1>Request campus access</h1><p className="muted">An administrator will review your details before an invitation is issued.</p>
    <AccessForm label="Submit request" submit={async fields => { await onboarding.request(fields) }} />
    <Button variant="ghost" onClick={() => setRequest(false)}>Back to sign in</Button></main>
  async function submit(e: FormEvent) {
    e.preventDefault(); if (busy) return
    setError(''); setNotice(''); setBusy(true)
    try {
      if (recover) {
        if (!z.email().safeParse(email.trim()).success) throw new Error('Enter a valid email address.')
        await backend.auth.recover(email.trim(), location.origin)
        setNotice('If this account exists, a recovery link has been requested.')
      } else {
        if (!credentials.safeParse({ email: email.trim(), password }).success) throw new Error('Enter a valid email and password.')
        await backend.auth.login(email.trim(), password)
        setPassword(''); navigate('/explore', { replace: true })
      }
    } catch { setError(recover ? 'Recovery could not be requested. Try again.' : 'Sign in failed. Check your details and connection.') }
    finally { setBusy(false) }
  }
  return <main className="content-page auth-page"><div className="page-heading"><h1 className="wordmark">UNFOUND</h1></div>
    <h1>{recover ? 'Reset your password' : 'Sign in to UNFOUND'}</h1>
    <p className="muted">{recover ? 'Request a password recovery link.' : 'Access is by invitation. Campus membership requires approval.'}</p>
    <form className="form-stack" onSubmit={submit}>
      <Field label="Email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
      {!recover && <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required />}
      <ErrorMessage>{error}</ErrorMessage>{notice && <p role="status">{notice}</p>}
      <Button type="submit" disabled={busy}>{busy ? 'Please wait…' : recover ? 'Request recovery link' : 'Sign in'}</Button>
      <Button variant="ghost" onClick={() => { setRecover(!recover); setError(''); setNotice('') }}>{recover ? 'Back to sign in' : 'Forgot password?'}</Button>
      {!recover && <Button variant="ghost" onClick={() => setRequest(true)}>Request access</Button>}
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
  const campus = selected || live.campus?.id || live.campuses[0]?.id || ''
  async function logout() {
    await live.backend.auth.logout(); navigate('/auth', { replace: true })
  }
  if (live.member && typeof state?.returnTo === 'string' && /^\/(?!\/)/.test(state.returnTo)) {
    return <Navigate to={state.returnTo} replace />
  }
  return <Screen title="Campus membership" back="/auth"><h1>{live.member ? 'Campus access' : 'Verify campus membership'}</h1>
    <p className="muted">{live.member ? 'Your selected campus is verified.' : live.accessStatus === 'pending'
      ? 'Your request is awaiting administrator approval.' : live.accessStatus === 'suspended'
        ? 'Campus access is suspended. Contact your campus administrator.' : 'Choose a campus to request access.'}</p>
    <div className="form-stack"><label className="field">Campus<select value={campus} onChange={e => setSelected(e.target.value)}>
      {live.campuses.map(c => <option key={c.id} value={c.id}>{c.name} · {c.university_name}</option>)}
    </select></label>
      <Button variant="secondary" disabled={!campus} onClick={() => { live.selectCampus(campus); navigate('/membership', { replace: true }) }}>Select campus</Button>
      {live.accessStatus !== 'suspended' && !live.member && <Button onClick={() => void live.backend.auth.logout()
        .then(() => navigate('/auth?request=1', { replace: true })).catch(() => setError('Sign out failed. Try again.'))}>Request access</Button>}
      {live.member && <ActionLink to="/explore">Continue to explore</ActionLink>}
      <ErrorMessage>{error}</ErrorMessage><Button variant="ghost" onClick={() => void logout().catch(() => setError('Sign out failed. Try again.'))}>Sign out</Button>
    </div>
  </Screen>
}

export function LiveProfile() {
  const live = useLive(), { account } = useDemo(), navigate = useNavigate(), query = useQueryClient()
  const [name, setName] = useState(account?.name ?? ''), [avatar, setAvatar] = useState('')
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(0), [error, setError] = useState(''), [notice, setNotice] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault(); if (busy || !account || !live.session) return
    if (!z.string().trim().min(1).max(80).safeParse(name).success) { setError('Enter a name up to 80 characters.'); return }
    setBusy(true); setError(''); setNotice('')
    try {
      await live.backend.profile.updateName(account.id, name.trim())
      if (avatar) {
        const id = await uploadWithProgress('avatars', await imageBlob(avatar), live.session, setProgress)
        await live.backend.profile.setAvatar(id); setAvatar('')
      }
      await live.refresh(); setNotice('Profile saved.')
    } catch (err) { setError(message(err)) } finally { setBusy(false) }
  }
  async function logout() {
    try { await live.backend.auth.logout(); query.clear(); navigate('/auth', { replace: true }) }
    catch { setError('Sign out failed. Check your connection and retry.') }
  }
  return <main className="content-page profile-page"><h1 className="sr-only">Profile</h1>
    <div className="profile-intro">{live.avatar ? <img className="avatar" src={live.avatar} alt="" /> :
      <span className="avatar">{account?.name.split(' ').map(s => s[0]).join('')}</span>}
      <div><strong>{account?.name}</strong><small>{live.campus?.name} · {live.admin ? 'Administrator' : 'Student'}</small></div></div>
    <div className="facts two-col"><div><strong>{live.stats.created}</strong>Treasures hidden</div>
      <div><strong>{live.stats.discovered}</strong>Treasures discovered</div></div>
    <Link className="row-link" to="/my-treasures">My treasures <ArrowRight size={18} /></Link>
    <Link className="row-link" to="/archive?mine=1">Discovery history <ArrowRight size={18} /></Link>
    <Link className="row-link" to="/membership">Campus membership <ArrowRight size={18} /></Link>
    {live.admin && <Link className="row-link" to="/moderation"><Shield size={18} /> Moderation queue <ArrowRight size={18} /></Link>}
    <h2>Profile settings</h2><form className="form-stack" onSubmit={save}>
      <Field label="Display name" value={name} maxLength={80} onChange={e => setName(e.target.value)} required />
      <PhotoPicker label="Profile photograph" value={avatar} onChange={setAvatar} maxBytes={30000} />
      <ErrorMessage>{error}</ErrorMessage>{notice && <p role="status">{notice}</p>}
      <Button type="submit" disabled={busy}>{busy ? `Saving… ${progress}%` : 'Save profile'}</Button>
    </form>
    <button className="row-link" onClick={() => void logout()}><LogOut size={18} /> Sign out</button>
  </main>
}

export function LiveModeration() {
  const live = useLive(), [tab, setTab] = useState<'reports' | 'onboarding'>('reports')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const uid = live.session?.user.id, campus = live.campus?.id
  const reports = useQuery({ queryKey: ['live', uid, 'reports', campus],
    queryFn: () => live.backend.moderation.queue(campus!), enabled: !!campus && live.admin && tab === 'reports' })
  async function act(fn: () => Promise<unknown>) {
    if (busy) return
    setBusy(true); setError('')
    try { await fn(); await live.refresh() } catch { setError('Review failed. Check your access and retry.') } finally { setBusy(false) }
  }
  if (!live.admin || !campus) return <Screen title="Moderation" back="/profile"><p role="alert">Administrator access required.</p></Screen>
  return <Screen title="Moderation" back="/profile"><div className="chips">
    <Button variant={tab === 'reports' ? 'primary' : 'secondary'} onClick={() => setTab('reports')}>Reports</Button>
    <Button variant={tab === 'onboarding' ? 'primary' : 'secondary'} onClick={() => setTab('onboarding')}>Student access</Button></div>
    {tab === 'onboarding' && uid ? <LiveOnboarding campus={campus} user={uid} /> : <>
    <ErrorMessage>{error}</ErrorMessage>
    {reports.isPending && <p role="status">Loading review queue…</p>}
    {reports.error && <><ErrorMessage>Unable to load the queue.</ErrorMessage><Button variant="secondary" onClick={() => void reports.refetch()}>Retry</Button></>}
    {reports.data?.filter(r => r.status === 'open').map(r => <article className="outlined management-card" key={r.id}>
      <strong>{r.reason}</strong><p>{r.details || 'No additional details.'}</p>
      <Link to={`/treasures/${r.treasure_id}`}>View listing</Link>
      <div className="chips"><Button variant="secondary" disabled={busy} onClick={() => void act(() => live.backend.moderation.resolve(r.id, 'dismissed', 'Administrator review'))}>Dismiss</Button>
        <ConfirmAction label="Remove listing" title="Remove listing?" description="This hides the listing from campus discovery."
          disabled={busy} action={async () => { await live.backend.moderation.resolve(r.id, 'removed', 'Administrator review'); await live.refresh() }} />
      </div>
    </article>)}
    {!reports.isPending && !reports.error && (reports.data?.filter(x => x.status === 'open').length ?? 0) === 0 &&
      <p role="status">No pending items.</p>}
    </>}
  </Screen>
}
