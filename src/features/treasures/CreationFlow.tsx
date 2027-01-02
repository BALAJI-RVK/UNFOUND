import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Camera } from 'lucide-react'
import { Screen, ErrorMessage } from '../../components/Screen'
import { Button, Field } from '../../components/ui'
import { useDemo } from '../../demo/context'
import { buildings, categories, defaultPlace, difficulties, type Category, type Difficulty, type Draft } from '../../demo/store'
import { compressImage } from '../../demo/images'
import { GeographicMap } from '../explore/GeographicMap'
import { campus } from '../../geo/campus'
import { destination, zoneWithin } from '../../geo/geometry'

export function PhotoPicker({ value, onChange, label = 'Artwork photograph', maxBytes = 150_000, avatar }:
  { value: string; onChange: (s: string) => void; label?: string; maxBytes?: number; avatar?: string }) {
  const [error, setError] = useState(''), [progress, setProgress] = useState<number | null>(null)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => { active.current?.abort() }, [])
  async function select(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
    active.current?.abort()
    const controller = new AbortController(); active.current = controller
    setProgress(0); setError('')
    try {
      const result = await compressImage(file, maxBytes, { signal: controller.signal, progress: setProgress })
      if (!controller.signal.aborted) onChange(result)
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Image could not be processed.')
    } finally { if (active.current === controller) { active.current = null; setProgress(null) } }
  }
  const input = <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={label} disabled={progress !== null} onChange={e => void select(e)} />
  return <div className="field">{avatar !== undefined ? <label className="avatar-picker" title="Change profile photograph">
    {value || avatar ? <img className="avatar" src={value || avatar} alt="Profile photograph" /> : <span className="avatar" aria-hidden="true">U</span>}
    <span className="avatar-camera"><Camera size={17} /></span>{input}
  </label> : <><span>{label}</span><label className="photo-picker">
    {value ? <img src={value} alt="Selected photograph preview" /> : <Camera size={24} />}
    <span>{value ? 'Replace photo' : 'Choose photo'}<small>JPEG, PNG or WebP · up to {Math.round(maxBytes / 1000)} KB after compression</small></span>{input}
  </label></>}
    {progress !== null && <div className="chips" role="status"><span>Optimizing photograph · {progress}%</span>
      <Button variant="ghost" onClick={() => active.current?.abort()}>Cancel</Button></div>}
    <ErrorMessage>{error}</ErrorMessage></div>
}
export function CreationFlow() {
  const { treasures, account, service, credit } = useDemo()
  const [params] = useSearchParams()
  const [openedAt] = useState(Date.now)
  const editId = params.get('edit')
  const existing = treasures.find(t => t.id === editId && t.creatorId === account?.id && t.status === 'Active')
  const [draft, setDraft] = useState<Draft>(() => existing ? { ...existing } : {
    title: '', category: 'Letters', story: '', clues: [''], difficulty: 'Moderate',
    anonymous: !credit, image: '', place: defaultPlace(), expires: Date.now() + 30 * 86400000,
  })
  const [error, setError] = useState(''), [safe, setSafe] = useState(false)
  const { pathname } = useLocation(), navigate = useNavigate()
  const step = pathname.endsWith('/location') ? 2 : pathname.endsWith('/review') ? 3 : 1
  const suffix = editId ? '?edit=' + encodeURIComponent(editId) : ''
  const patch = (changes: Partial<Draft>) => { setDraft(d => ({ ...d, ...changes })); setError('') }
  const place = (changes: Partial<Draft['place']>) => patch({ place: { ...draft.place, ...changes } })
  function validateText() {
    if (draft.title.trim().length < 3) throw new Error('Enter a title of at least 3 characters.')
    if (draft.story.trim().length < 10) throw new Error('Enter a story of at least 10 characters.')
    if (!draft.clues.some(c => c.trim())) throw new Error('Add at least one field clue.')
  }
  function submit(e: FormEvent) {
    e.preventDefault(); setError('')
    try {
      validateText()
      if (step === 1) { navigate('/hide/location' + suffix); return }
      if (step === 2) {
        if (draft.place.mode === 'outdoor' && !zoneWithin(campus.boundary, draft.place.center, draft.place.radius))
          throw new Error('Move the entire search zone inside the provisional campus boundary.')
        navigate('/hide/review' + suffix); return
      }
      if (!safe) throw new Error('Confirm that the placement is safe and publicly accessible.')
      const cleaned = { ...draft, clues: draft.clues.map(c => c.trim()).filter(Boolean), image: draft.image || '/artworks/terracotta.jpg' }
      const t = existing ? (service.update(existing.id, cleaned), existing) : service.publish(cleaned)
      navigate('/publish-confirmation', { state: { id: t.id, edited: !!existing } })
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save treasure.') }
  }
  if (editId && !existing) return <Screen title="Edit treasure"><ErrorMessage>Treasure cannot be edited.</ErrorMessage><Link to="/my-treasures">Back to my treasures</Link></Screen>
  return <Screen title={step === 1 ? (existing ? 'Edit treasure' : 'Hide a treasure') : step === 2 ? 'Select location' : 'Review & publish'}
    step={step} back={step === 1 ? '/explore' : (step === 2 ? '/hide' : '/hide/location') + suffix}
    action={<Button type="submit" form="creation-form" className="full">{step === 1 ? 'Continue to location →' : step === 2 ? 'Review & publish →' : existing ? 'Save changes' : 'Publish treasure'}</Button>}>
    <form id="creation-form" onSubmit={submit} className="form-stack">
      {step === 1 && <>
        <PhotoPicker value={draft.image} onChange={image => patch({ image })} />
        {!draft.image && <Button variant="secondary" onClick={() => patch({ image: '/artworks/terracotta.jpg' })}>Use sample artwork</Button>}
        <Field label="Title" value={draft.title} maxLength={80} onChange={e => patch({ title: e.target.value })} required minLength={3} />
        <div className="two-col"><label className="field">Category<select value={draft.category} onChange={e => patch({ category: e.target.value as Category })}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
          <label className="field">Difficulty<select value={draft.difficulty} onChange={e => patch({ difficulty: e.target.value as Difficulty })}>{difficulties.map(d => <option key={d}>{d}</option>)}</select></label></div>
        <label className="field">Story<textarea value={draft.story} maxLength={1000} required minLength={10} onChange={e => patch({ story: e.target.value })} /></label>
        {draft.clues.map((clue, i) => <Field key={i} label={`Field clue ${i + 1}`} value={clue} maxLength={200} onChange={e => patch({ clues: draft.clues.map((c, n) => n === i ? e.target.value : c) })} />)}
        <Button variant="secondary" disabled={draft.clues.length >= 5} onClick={() => patch({ clues: [...draft.clues, ''] })}>Add clue</Button>
        <label className="check-row"><input type="checkbox" checked={draft.anonymous} onChange={e => patch({ anonymous: e.target.checked })} /> Hide creator name</label>
        <label className="field">Active duration<select value={Math.round((draft.expires - openedAt) / 86400000)} onChange={e => patch({ expires: openedAt + Number(e.target.value) * 86400000 })}>
          {[7, 14, 30].map(n => <option value={n} key={n}>{n} days</option>)}</select></label>
      </>}
      {step === 2 && <>
        <div className="segmented">{(['outdoor', 'indoor'] as const).map(mode => <Button key={mode} variant={draft.place.mode === mode ? 'primary' : 'ghost'} onClick={() => place({ mode })}>{mode === 'outdoor' ? 'Outdoor' : 'Indoor'}</Button>)}</div>
        {draft.place.mode === 'outdoor' ? <>
          <p className="muted">Select a public search area on the provisional map. The center represents the search zone. Choose a safe, publicly accessible area.</p>
          <div className="location-map"><GeographicMap treasures={[]} selected={null} onSelect={() => {}} onPlace={center => place({ center })} placement={draft.place} /></div>
          <label className="field">Public search radius · {draft.place.radius} m<input type="range" min="5" max="100" value={draft.place.radius} onChange={e => place({ radius: Number(e.target.value) })} /></label>
          <p className="muted">Recommended starting range 25–50 m. Advanced range 5–100 m.</p>
          <div className="chips" aria-label="Adjust zone center by 10 meters">{([['North', 0], ['East', 90], ['South', 180], ['West', 270]] as const).map(([label, bearing]) =>
            <Button key={label} variant="secondary" onClick={() => place({ center: destination(draft.place.center, 10, bearing) })}>{label}</Button>)}</div>
          {!zoneWithin(campus.boundary, draft.place.center, draft.place.radius) && <ErrorMessage>The search zone must fit within the provisional boundary.</ErrorMessage>}
        </> : <>
          <label className="field">Building<select value={draft.place.building} onChange={e => place({ building: e.target.value })}>{buildings.map(b => <option key={b}>{b}</option>)}</select></label>
          <label className="field">Floor<select value={draft.place.floor} onChange={e => place({ floor: e.target.value })}>{['Ground', '1', '2', '3'].map(f => <option key={f}>{f}</option>)}</select></label>
          <Field label="Permitted room (optional)" value={draft.place.room} maxLength={60} onChange={e => place({ room: e.target.value })} />
          <p className="muted">Building and floor options are fictional examples. Use permitted public areas only. GPS cannot identify rooms or floors.</p>
        </>}
      </>}
      {step === 3 && <>
        <div className="outlined"><small>Discovery code · Creator copy</small><p className="code-note">{existing ? existing.code : 'Generated on publish'}</p><p className="muted">Record the code from the confirmation screen and place it with the artwork.</p></div>
        <div className="photo-preview"><img src={draft.image || '/artworks/terracotta.jpg'} alt="" /><span><small className="accent">{draft.category} · {draft.difficulty}</small><strong>{draft.title || 'Untitled'}</strong></span></div>
        <p>{draft.story}</p><p className="muted">{draft.place.mode === 'outdoor' ? `Outdoor · ${draft.place.radius} m search zone` : `${draft.place.building} · Floor ${draft.place.floor}`}</p>
        <div className="review-facts"><strong>Publication details</strong>
          <p>{draft.difficulty} · {draft.anonymous ? 'Anonymous creator' : 'Creator credited'}</p>
          <p>Expires {new Date(draft.expires).toLocaleDateString()}</p>
          <div><strong>Field clues</strong>{draft.clues.filter(c => c.trim()).map((c, i) => <p key={i}>{i + 1}. {c}</p>)}</div>
          {draft.place.mode === 'indoor' && draft.place.room && <p>Permitted room · {draft.place.room}</p>}
          <Link className="row-link" to={`/hide${suffix}`}>Edit story and settings</Link>
          <Link className="row-link" to={`/hide/location${suffix}`}>Edit location</Link>
        </div>
        <p className="muted">Use a safe public area. Keep paths clear and avoid restricted spaces.</p>
        <label className="check-row"><input type="checkbox" checked={safe} onChange={e => setSafe(e.target.checked)} /> Safe, publicly accessible placement confirmed</label>
      </>}
      <ErrorMessage>{error}</ErrorMessage>
    </form>
  </Screen>
}
