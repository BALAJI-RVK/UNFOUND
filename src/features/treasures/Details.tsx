import { useState, type FormEvent, type ReactNode } from 'react'
import { useParams } from 'react-router'
import { Flag } from 'lucide-react'
import { ActionLink, ErrorMessage, Screen } from '../../components/Screen'
import { Button, Overlay, OverlayClose } from '../../components/ui'
import { useDemo } from '../../demo/context'
import type { Treasure } from '../../demo/store'
import { useGeolocation } from '../../geo/location'
import { zoneDistance } from '../../geo/geometry'
import { treasureStatusLabel } from '../discovery/status'

export function ArtworkRow({ treasure: t }: { treasure: Treasure }) {
  return <div className="photo-preview"><img src={t.image} alt="" /><span><small className="accent">{t.category} · {t.difficulty}</small><strong>{t.title}</strong></span></div>
}
function ReportForm({ id }: { id: string }) {
  const { service } = useDemo()
  const [reason, setReason] = useState('Safety concern'), [details, setDetails] = useState('')
  const [error, setError] = useState(''), [done, setDone] = useState(false)
  function submit(e: FormEvent) {
    e.preventDefault()
    try { service.report(id, reason, details); setDone(true); setError('') }
    catch (err) { setError(err instanceof Error ? err.message : 'Report failed.') }
  }
  if (done) return <><p role="status">Report sent to the demo moderation queue.</p><OverlayClose>Close</OverlayClose></>
  return <form className="form-stack" onSubmit={submit}>
    <label className="field">Reason<select value={reason} onChange={e => setReason(e.target.value)}>
      {['Safety concern', 'Missing item', 'Clue accuracy', 'Privacy concern', 'Other'].map(r => <option key={r}>{r}</option>)}</select></label>
    <label className="field">Details (optional)<textarea maxLength={500} value={details} onChange={e => setDetails(e.target.value)} /></label>
    <ErrorMessage>{error}</ErrorMessage><Button type="submit">Submit report</Button>
  </form>
}
export function Details({ reportContent }: { reportContent?: ReactNode }) {
  const { id } = useParams(), { treasures, account, now, mode: appMode } = useDemo()
  const { fix, mode } = useGeolocation()
  const t = treasures.find(item => item.id === id)
  if (!t || t.hidden && t.creatorId !== account?.id && account?.role !== 'admin') return <Screen title="Treasure details"><p>Treasure not found.</p><ActionLink to="/explore">Return to explore</ActionLink></Screen>
  const active = !t.hidden && t.status === 'Active' && t.expires > now
  const proximity = fix && t.place.mode === 'outdoor' ? zoneDistance(fix.position, t.place.center, t.place.radius, fix.accuracy) : null
  return <Screen title="Treasure details" trailing={<Overlay title="Report treasure" trigger={<Button variant="ghost" aria-label="Report"><Flag size={18} /></Button>}>{reportContent ?? <ReportForm id={t.id} />}</Overlay>} action={active && !t.pendingDiscovery && t.creatorId !== account?.id
    ? <ActionLink to={`/claim/${t.id}`}>I found it</ActionLink> : <ActionLink to="/explore/list">Return to explore</ActionLink>}>
    <img className="screen-hero" src={t.image} alt={t.title} />
    <div className="card-meta"><span className="accent">{t.category}</span><small>Difficulty: {t.difficulty}</small></div>
    <h1>{t.title}</h1><p className="muted">{t.anonymous ? 'Placed anonymously' : `Placed by ${t.creatorName}`} · {treasureStatusLabel(t, now)}</p>
    {t.pendingDiscovery && <p role="status">{t.claimStatus === 'pending' ? 'Your claim is awaiting creator confirmation.' :
      t.creatorId === account?.id ? 'Review the pending claim in My treasures.' : 'A discovery is awaiting creator confirmation.'}</p>}
    {active && !t.pendingDiscovery && t.creatorId !== account?.id && <p className="muted">Found the physical object? Use I found it to enter its attached code.</p>}
    {appMode === 'live' && <p className="muted">Expires {new Date(t.expires).toLocaleDateString()}</p>}
    <div className="facts"><div>Distance to zone<strong>{proximity ? `~${Math.round(proximity.areaDistance)} m` : 'Unavailable'}</strong></div><div>Search radius<strong>{t.place.mode === 'outdoor' ? `${t.place.radius} m zone` : 'Indoor'}</strong></div>
      <div>Environment<strong>{t.place.mode === 'outdoor' ? 'Outdoor' : t.place.building}</strong></div></div>
    {proximity && <p className="muted">{mode === 'simulated' ? 'Simulated' : 'Device'} location · ~{Math.round(proximity.centerDistance)} m to zone center</p>}
    {t.place.mode === 'indoor' && <p>{t.place.floor}{t.place.room ? ` · ${t.place.room}` : ''}</p>}
    {appMode === 'live' && t.place.mode === 'indoor' && !t.place.buildingPosition && <p className="muted">Map position unavailable. Follow the location details and clues.</p>}
    {t.place.mode === 'indoor' && t.place.description && <p>{t.place.description}</p>}
    <h2>Story</h2><p>{t.story}</p><h2>Field clues</h2>
    {t.clues.map((clue, i) => <p className="outlined" key={i}><span className="accent">0{i + 1}</span> &nbsp; {clue}</p>)}
  </Screen>
}
