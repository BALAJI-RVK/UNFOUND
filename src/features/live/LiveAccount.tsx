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

const credentials = z.object({ email: z.email(), password: z.string().min(8) })
const passwordSchema = z.string().min(8, 'Use at least 8 characters.')
const message = (err: unknown) => err instanceof Error ? err.message : 'The request failed. Please retry.'

export function LiveAuth() {
  const { backend, session, member, authReady } = useLive(), navigate = useNavigate()
  const [recover, setRecover] = useState(false), [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false)
  if (session && !recover) return authReady ? <Navigate to={member ? '/explore' : '/membership'} replace /> : <p role="status">Restoring session…</p>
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
  const [selected, setSelected] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const campus = selected || live.campus?.id || live.campuses[0]?.id || ''
  async function request() {
    if (!campus || busy) return
    setBusy(true); setError('')
    try { await live.backend.memberships.request(campus); live.selectCampus(campus); await live.refresh() }
    catch { setError('Membership request could not be submitted.') } finally { setBusy(false) }
  }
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
      <Button variant="secondary" disabled={!campus || busy} onClick={() => { live.selectCampus(campus); navigate('/membership', { replace: true }) }}>Select campus</Button>
      {live.accessStatus !== 'pending' && live.accessStatus !== 'suspended' && !live.member &&
        <Button disabled={!campus || busy} onClick={() => void request()}>Request membership</Button>}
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
  const live = useLive(), [tab, setTab] = useState<'reports' | 'members'>('reports')
  const [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const uid = live.session?.user.id, campus = live.campus?.id
  const reports = useQuery({ queryKey: ['live', uid, 'reports', campus],
    queryFn: () => live.backend.moderation.queue(campus!), enabled: !!campus && live.admin && tab === 'reports' })
  const members = useQuery({ queryKey: ['live', uid, 'review', campus],
    queryFn: () => live.backend.memberships.reviewQueue(campus!), enabled: !!campus && live.admin && tab === 'members' })
  async function act(fn: () => Promise<unknown>) {
    if (busy) return
    setBusy(true); setError('')
    try { await fn(); await live.refresh() } catch { setError('Review failed. Check your access and retry.') } finally { setBusy(false) }
  }
  if (!live.admin || !campus) return <Screen title="Moderation" back="/profile"><p role="alert">Administrator access required.</p></Screen>
  const query = tab === 'reports' ? reports : members
  return <Screen title="Moderation" back="/profile"><div className="chips">
    <Button variant={tab === 'reports' ? 'primary' : 'secondary'} onClick={() => setTab('reports')}>Reports</Button>
    <Button variant={tab === 'members' ? 'primary' : 'secondary'} onClick={() => setTab('members')}>Memberships</Button></div>
    <ErrorMessage>{error}</ErrorMessage>
    {query.isPending && <p role="status">Loading review queue…</p>}
    {query.error && <><ErrorMessage>Unable to load the queue.</ErrorMessage><Button variant="secondary" onClick={() => void query.refetch()}>Retry</Button></>}
    {tab === 'reports' ? reports.data?.filter(r => r.status === 'open').map(r => <article className="outlined management-card" key={r.id}>
      <strong>{r.reason}</strong><p>{r.details || 'No additional details.'}</p>
      <Link to={`/treasures/${r.treasure_id}`}>View listing</Link>
      <div className="chips">{(['dismissed', 'removed'] as const).map(a => <Button key={a} disabled={busy}
        variant={a === 'removed' ? 'danger' : 'secondary'} onClick={() => void act(() => live.backend.moderation.resolve(r.id, a, 'Administrator review'))}>
        {a === 'removed' ? 'Remove listing' : 'Dismiss'}</Button>)}</div>
    </article>) : members.data?.map(m => <article className="outlined management-card" key={m.user_id}>
      <strong>{m.display_name}</strong><p>{m.status}</p><div className="chips">
        <Button disabled={busy} onClick={() => void act(() => live.backend.memberships.review(campus, m.user_id, 'verified'))}>Approve</Button>
        <Button variant="secondary" disabled={busy} onClick={() => void act(() => live.backend.memberships.review(campus, m.user_id, 'suspended'))}>Suspend</Button>
      </div></article>)}
    {!query.isPending && !query.error && (query.data?.filter(x => x.status === 'open' || x.status === 'pending').length ?? 0) === 0 &&
      <p role="status">No pending items.</p>}
  </Screen>
}
