import { Link, useParams } from 'react-router'
import { ArrowLeft, ArrowRight, Flag, Plus, Shield, LogOut, Camera } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, Field, Overlay } from '../../components/ui'
import { treasures } from '../explore/data'

const primary = (to: string, text: string) => <Link className="button button-primary full" to={to}>{text}</Link>
function Frame({ title, step, children, action }: { title: string; step?: string; children: ReactNode; action?: ReactNode }) {
  return <main className="screen">
    <header className="screen-header"><Link to="/explore" aria-label="Back to explore"><ArrowLeft size={20} /></Link><strong>{title}</strong><span>{step}</span></header>
    {step && <div className="steps">{[1, 2, 3].map(n => <i key={n} className={n <= Number(step[5]) ? 'filled' : ''} />)}</div>}
    <div className="screen-body">{children}</div>{action && <footer className="screen-action">{action}</footer>}
  </main>
}
export function Details() {
  const { id } = useParams()
  const t = treasures.find(item => item.id === id) || treasures[0]
  return <Frame title="Treasure details" action={primary(`/claim/${t.id}`, 'I found it')}>
    <img className="screen-hero" src={t.image} alt={t.title} />
    <div className="card-meta"><span className="accent">{t.category}</span><small>Difficulty: Moderate</small></div>
    <h1>{t.title}</h1><p className="muted">Placed by Maya Lin-Kuo · Hidden 3 days ago</p>
    <div className="facts"><div>Distance<strong>~{t.distance} m</strong></div><div>Search radius<strong>{t.radius} m zone</strong></div><div>Environment<strong>Outdoor</strong></div></div>
    <h2>Story</h2><p>{t.story}</p><h2>Field clues</h2>
    <p className="outlined">01 &nbsp; Look near the courtyard retaining wall.</p>
    <Overlay title="Report treasure" trigger={<Button variant="secondary"><Flag size={16} /> Report</Button>}>
      <p className="muted">Reporting will be available in a later phase.</p>
    </Overlay>
  </Frame>
}
export function Hide() {
  return <Frame title="Hide a treasure" step="Step 1 / 3" action={primary('/hide/location', 'Continue to location →')}>
    <label className="field"><span>Artwork photograph</span><div className="photo-preview"><img src="/artworks/terracotta.jpg" alt="" /><span>terracotta_relief.jpg<small className="accent"><Camera size={14} /> Replace photo</small></span></div></label>
    <Field label="Title" defaultValue="Terracotta Relief No. 4" />
    <div className="two-col"><label className="field">Category<select defaultValue="Ceramic"><option>Ceramic</option><option>Print</option></select></label>
      <label className="field">Difficulty<select defaultValue="Moderate"><option>Moderate</option><option>Easy</option></select></label></div>
    <label className="field">Story<textarea defaultValue="Fired from raw stoneware and unglazed to weather with the courtyard concrete." /></label>
    <Field label="Placement clue" defaultValue="Waist height along the north-facing retaining wall." />
    <label className="check-row"><input type="checkbox" /> Hide creator name</label>
    <label className="field">Active duration<select><option>30 days</option><option>7 days</option></select></label>
  </Frame>
}
export function LocationSelection() {
  return <Frame title="Select location" step="Step 2 / 3" action={primary('/hide/review', 'Review & publish →')}>
    <div className="segmented"><span className="chosen">Outdoor</span><span>Indoor</span></div>
    <div className="location-preview"><span>Illustrative search zone</span><i /></div>
    <label className="field">Public search radius <input type="range" min="15" max="75" defaultValue="35" /></label>
  </Frame>
}
export function Review() {
  return <Frame title="Review & publish" step="Step 3 / 3" action={primary('/publish-confirmation', 'Publish treasure')}>
    <div className="outlined"><small>Discovery code · Creator copy</small><h1>UNF-482-K9</h1><p className="muted">Write or attach this code to your physical artwork.</p></div>
    <ArtworkRow /><label className="check-row"><input type="checkbox" /> Safe-placement confirmation</label>
  </Frame>
}
function ArtworkRow({ index = 0 }: { index?: number }) {
  const t = treasures[index % treasures.length]
  return <div className="photo-preview outlined"><img src={t.image} alt="" /><span><small className="accent">{t.category}</small><strong>{t.title}</strong></span></div>
}
export function Claim() {
  return <Frame title="Claim treasure" action={primary('/discovery/success', 'Verify & claim')}>
    <ArtworkRow /><Field label="Discovery code" placeholder="Enter code" />
    <div className="field"><span>Proof photograph (optional)</span><div className="upload-preview"><Camera size={22} /> Add a field photo<small>Visible in your Archive only</small></div></div>
  </Frame>
}
export function Success({ published = false }: { published?: boolean }) {
  return <Frame title={published ? 'Publish confirmation' : 'Discovery recorded'} action={primary(published ? '/my-treasures' : '/archive', published ? 'View my treasures' : 'View in Archive')}>
    <small>{published ? 'Creator copy' : 'Entry #014 · Recorded today'}</small>
    <h1>{published ? 'Treasure published.' : 'Discovered and archived.'}</h1>
    <img className="screen-hero" src={treasures[0].image} alt={treasures[0].title} /><ArtworkRow />
  </Frame>
}
export function Archive() {
  return <main className="content-page"><div className="page-heading"><h1>Archive</h1><small>Documented finds</small></div>
    <div className="chips"><Button>All finds</Button><Button variant="secondary">My finds</Button></div>
    {treasures.map(t => <article className="archive-entry" key={t.id}><img src={t.image} alt={t.title} /><small className="accent">{t.category} · Outdoor</small><h2>{t.title}</h2><p>{t.story}</p></article>)}
  </main>
}
export function Profile() {
  return <main className="content-page"><div className="page-heading"><h1>UNFOUND</h1><small>North Campus</small></div>
    <div className="profile-intro"><span className="avatar">RK</span><div><strong>Rohan Kulkarni</strong><small> @rohan.k · Verified campus member</small></div></div>
    <div className="facts"><div><strong>4</strong>Treasures hidden</div><div><strong>7</strong>Treasures discovered</div></div>
    <Link className="row-link" to="/my-treasures">My treasures <ArrowRight size={18} /></Link>
    <h2>Settings & permissions</h2><p>Location access</p><p>Default creator credit</p><p>Campus verification</p>
    <Link className="row-link" to="/moderation"><Shield size={18} /> Moderation queue <ArrowRight size={18} /></Link>
    <Link className="row-link" to="/auth"><LogOut size={18} /> Sign out</Link>
  </main>
}
export function MyTreasures() {
  return <Frame title="My treasures" action={primary('/hide', 'Hide a treasure')}>
    <div className="chips">{['Active (2)', 'Claimed (1)', 'Missing (1)', 'Expired (1)'].map((s, i) => <Button key={s} variant={i ? 'secondary' : 'primary'}>{s}</Button>)}</div>
    <ArtworkRow /><ArtworkRow index={2} />
  </Frame>
}
export function Moderation() {
  return <Frame title="Moderation"><div className="chips"><Button>Open reports</Button><Button variant="secondary">Resolved</Button></div>
    {[3, 1, 2].map(i => <div className="outlined" key={i}><small className="accent">Safety review</small><ArtworkRow index={i} /><div className="chips"><Button variant="secondary">Dismiss</Button><Button variant="danger">Remove listing</Button></div></div>)}
  </Frame>
}
export function Auth() {
  return <main className="content-page auth-page"><div className="page-heading"><h1>UNFOUND</h1></div>
    <div className="chips"><Button>Sign in</Button><Button variant="secondary">Register</Button><Button variant="secondary">Verify</Button></div>
    <h1>Sign in to UNFOUND</h1><p className="muted">Use your verified campus email to hide, claim, and archive physical artworks.</p>
    <Field label="Campus email" type="email" placeholder="Your campus email" /><Field label="Password" type="password" />
    {primary('/explore', 'Sign in')}<p className="muted">Exact hiding coordinates are never shared publicly.</p>
  </main>
}
export function NotFound() {
  return <Frame title="Page not found"><p>This page is unavailable.</p><Link className="button button-secondary" to="/hide"><Plus size={16} /> Hide</Link>{primary('/explore', 'Return to explore')}</Frame>
}
