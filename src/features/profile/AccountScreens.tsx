import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Archive as ArchiveIcon, ArrowRight, BookOpen, ChevronRight, LogOut, Shield, UserRound } from 'lucide-react'
import { ActionLink, ErrorMessage, Screen } from '../../components/Screen'
import { Button, Overlay, OverlayClose } from '../../components/ui'
import { useDemo } from '../../demo/context'
import { accounts, statuses, type Status } from '../../demo/store'
import { ArtworkRow } from '../treasures/Details'
import { PhotoPicker } from '../treasures/CreationFlow'
import { LocationSettings } from '../../components/LocationSettings'
import { InstallControl } from '../../pwa/PwaStatus'

export function Archive({ extra, more, hasPending = false }: { extra?: ReactNode; more?: ReactNode; hasPending?: boolean }) {
  const { treasures, claims, account } = useDemo()
  const [params, setParams] = useSearchParams(), mine = params.get('mine') === '1'
  const items = treasures.filter(t => t.status === 'Claimed' && !t.hidden &&
    (!mine || claims.some(c => c.treasureId === t.id && c.finderId === account?.id)))
  return <main className="content-page archive-page"><h1 className="sr-only">Archive</h1>
    <div className="chips"><Button variant={mine ? 'secondary' : 'primary'} onClick={() => setParams({})}>All finds</Button>
      <Button variant={mine ? 'primary' : 'secondary'} onClick={() => setParams({ mine: '1' })}>My finds</Button></div>
    <div className="archive-grid">{items.map(t => <article className="archive-entry" key={t.id}><Link to={`/treasures/${t.id}`}><img src={t.image} alt={t.title} /></Link>
      <small className="accent">{t.category} · {t.place.mode}</small><h2><Link to={`/treasures/${t.id}`}>{t.title}</Link></h2><p>{t.story}</p>
      <small>{claims.some(c => c.treasureId === t.id && c.finderId === account?.id) ? 'Found by you' : 'Community find'}</small>
    </article>)}</div>
    {extra}
    {!items.length && !hasPending && <p role="status">No finds yet. <Link className="accent" to="/explore">Explore treasures</Link></p>}
    {more}
  </main>
}
export function Profile() {
  const { account, treasures, claims, credit, service } = useDemo(), navigate = useNavigate()
  const [avatar, setAvatar] = useState(''), [editing, setEditing] = useState(false)
  return <main className="content-page profile-page settings-page"><h1>Profile</h1>
    <div className="profile-hero"><PhotoPicker label="Change profile photograph" avatar="" value={avatar} onChange={setAvatar} maxBytes={30000} />
      <div><h2>{account?.name}</h2><p>KL University · Demo</p><small className="membership-label">{account?.role}</small></div></div>
    {avatar && <Button variant="secondary" onClick={() => setAvatar('')}>Remove demo preview</Button>}
    <div className="profile-stats"><div><strong>{treasures.filter(t => t.creatorId === account?.id).length}</strong><span>Hidden</span></div>
      <div><strong>{claims.filter(c => c.finderId === account?.id).length}</strong><span>Discovered</span></div></div>
    <section className="settings-group"><h2>Account</h2>
      <button className="settings-row" onClick={() => setEditing(!editing)}><UserRound size={20} /> Edit profile <ChevronRight size={18} /></button>
      {editing && <label className="check-row"><input type="checkbox" checked={credit} onChange={e => service.setCredit(e.target.checked)} /> Show creator credit by default</label>}
    </section>
    <section className="settings-group"><h2>Activity</h2>
      <Link className="settings-row" to="/my-treasures"><BookOpen size={20} /> My treasures <ChevronRight size={18} /></Link>
      <Link className="settings-row" to="/archive?mine=1"><ArchiveIcon size={20} /> My discoveries <ChevronRight size={18} /></Link>
      <Link className="settings-row" to="/archive"><ArchiveIcon size={20} /> Archive <ChevronRight size={18} /></Link>
    </section>
    <section className="settings-group"><h2>Preferences</h2><LocationSettings /><InstallControl /></section>
    {account?.role === 'admin' && <Link className="row-link" to="/moderation"><Shield size={18} /> Moderation queue <ArrowRight size={18} /></Link>}
    <Link className="row-link" to="/auth">Switch demo account <ArrowRight size={18} /></Link>
    <button className="row-link" onClick={() => { service.signOut(); navigate('/auth') }}><LogOut size={18} /> Sign out</button>
    <Overlay title="Reset demo data" trigger={<Button variant="secondary">Reset demo</Button>}>
      <p>Clear changes made during this demo and restore the sample data.</p>
      <Button variant="danger" onClick={() => { service.reset(); navigate('/explore') }}>Reset sample data</Button>
    </Overlay>
  </main>
}
export function MyTreasures() {
  const { treasures, account, service } = useDemo()
  const [filter, setFilter] = useState<Status>('Active'), [error, setError] = useState('')
  const own = treasures.filter(t => t.creatorId === account?.id)
  const items = own.filter(t => t.status === filter)
  return <Screen title="My treasures" back="/profile" action={<ActionLink to="/hide">Hide a treasure</ActionLink>}>
    <div className="chips">{statuses.map(s => <Button key={s} variant={filter === s ? 'primary' : 'secondary'} onClick={() => setFilter(s)}>{s} ({own.filter(t => t.status === s).length})</Button>)}</div>
    <ErrorMessage>{error}</ErrorMessage>
    {items.map(t => <article className="outlined management-card" key={t.id}><ArtworkRow treasure={t} />
      <p className="muted">{t.status} · {t.place.mode === 'outdoor' ? `${t.place.radius} m search zone` : `${t.place.building} · Floor ${t.place.floor}`}</p>
      <div className="chips"><Link className="button button-secondary" to={`/treasures/${t.id}`}>View listing</Link>
        {t.status === 'Active' && <>
          <Link className="button button-secondary" to={`/hide?edit=${t.id}`}>Edit</Link>
          {(['Missing', 'Expired'] as const).map(s => <Overlay key={s} title={`Mark as ${s.toLowerCase()}`} trigger={<Button variant="secondary">Mark {s.toLowerCase()}</Button>}>
            <p>Remove this treasure from active discovery?</p><Button variant="danger" onClick={() => {
              try { service.setStatus(t.id, s); setError('') } catch (err) { setError(err instanceof Error ? err.message : 'Update failed.') }
            }}>Confirm</Button>
          </Overlay>)}
        </>}
      </div>
    </article>)}
    {!items.length && <p role="status">No {filter.toLowerCase()} treasures.</p>}
  </Screen>
}
export function Auth() {
  const { service } = useDemo(), navigate = useNavigate()
  const [tab, setTab] = useState('Sign in'), [id, setId] = useState('student')
  const [verified, setVerified] = useState(false), [message, setMessage] = useState('')
  function submit(e: FormEvent) {
    e.preventDefault()
    if (tab === 'Register') { setTab('Verify'); setMessage('Demo registration selected. Confirm campus eligibility below.'); return }
    service.signIn(id); navigate('/explore')
  }
  return <main className="content-page auth-page"><div className="page-heading"><h1 className="wordmark">UNFOUND</h1><small>Demo access</small></div>
    <div className="chips">{['Sign in', 'Register', 'Verify'].map(s => <Button key={s} variant={tab === s ? 'primary' : 'secondary'} onClick={() => { setTab(s); setMessage(''); setVerified(false); if (s !== 'Sign in' && id === 'admin') setId('student') }}>{s}</Button>)}</div>
    <h1>{tab === 'Sign in' ? 'Sign in to UNFOUND' : tab === 'Register' ? 'Register a demo account' : 'Verify campus membership'}</h1>
    <p className="muted">Simulated access only. Choose a fictional account. No credentials are collected.</p>
    <form className="form-stack" onSubmit={submit}>
      <label className="field">Demo account<select value={id} onChange={e => { setId(e.target.value); setVerified(false) }}>
        {accounts.filter(a => tab === 'Sign in' || a.role === 'student').map(a => <option key={a.id} value={a.id}>{a.name} · {a.role}</option>)}</select></label>
      {tab === 'Verify' && <label className="check-row"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} required /> Simulate verified campus email</label>}
      {message && <p role="status">{message}</p>}
      <Button type="submit">{tab === 'Verify' ? 'Verify and enter' : tab === 'Register' ? 'Continue to verification' : 'Sign in with demo account'}</Button>
    </form>
  </main>
}
export function Moderation() {
  const { account, reports, treasures, service } = useDemo()
  const [tab, setTab] = useState<'Open' | 'Resolved'>('Open'), [error, setError] = useState(''), [notice, setNotice] = useState('')
  if (account?.role !== 'admin') return <Screen title="Moderation" back="/profile"><p role="alert">A demo administrator account is required.</p><ActionLink to="/auth">Switch demo account</ActionLink></Screen>
  const items = reports.filter(r => tab === 'Open' ? r.status === 'Open' : r.status !== 'Open')
  return <Screen title="Moderation" back="/profile">
    <div className="chips">{(['Open', 'Resolved'] as const).map(s => <Button key={s} variant={tab === s ? 'primary' : 'secondary'} onClick={() => setTab(s)}>{s} reports</Button>)}</div>
    <ErrorMessage>{error}</ErrorMessage>
    {notice && <p role="status">{notice}</p>}
    {items.map(r => <article className="outlined management-card" key={r.id}><small className="accent">{r.reason} · {r.status}</small>
      {treasures.find(t => t.id === r.treasureId) && <ArtworkRow treasure={treasures.find(t => t.id === r.treasureId)!} />}
      <p>{r.details || 'No additional details.'}</p>
      {r.status === 'Open' && <div className="chips">
        <Button variant="secondary" onClick={() => {
          try { service.moderate(r.id, 'Dismissed'); setError(''); setNotice('Report dismissed.') }
          catch (err) { setError(err instanceof Error ? err.message : 'Review failed.') }
        }}>Dismiss</Button>
        <Overlay title="Remove listing?" trigger={<Button variant="danger">Remove listing</Button>}>
          <p>This hides the listing from discovery.</p>
          <Button variant="danger" onClick={() => {
            try { service.moderate(r.id, 'Removed'); setError(''); setNotice('Listing removed.') }
            catch (err) { setError(err instanceof Error ? err.message : 'Review failed.') }
          }}>Confirm removal</Button><OverlayClose>Cancel</OverlayClose>
        </Overlay>
      </div>}
    </article>)}
    {!items.length && <p role="status">No {tab.toLowerCase()} reports.</p>}
  </Screen>
}
