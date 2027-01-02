import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ActionLink, ErrorMessage, Screen } from '../../components/Screen'
import { Button, Field, Overlay } from '../../components/ui'
import { useDemo } from '../../demo/context'
import { categories, defaultPlace, difficulties, statuses, type Category, type Difficulty, type Draft, type Status } from '../../demo/store'
import { validPosition, type LngLat } from '../../geo/geometry'
import { currentPosition } from '../../services/access-gateway'
import { useLive } from '../../services/live/LiveProvider'
import { draftSchema } from '../../services/live/models'
import { useImageUpload } from '../../services/live/uploads'
import type { TreasureInput } from '../../services/backend'
import { GeographicMap } from '../explore/GeographicMap'
import { ArtworkRow } from '../treasures/Details'
import { PhotoPicker } from '../treasures/CreationFlow'
import { Archive } from '../profile/AccountScreens'
import { ownerLabBounds, ownerLabId } from '../../geo/owner-lab'
import { ownerLab } from '../../services/owner-lab'
import { ConfirmAction } from './Onboarding'
import { homeCampusId } from '../../geo/owner-lab'
import { clearIndoorDraft, readIndoorDraft, saveIndoorDraft } from '../../services/live/indoor-draft'
import { DiscoveryCodeCard, DiscoveryCodeInput } from '../discovery/DiscoveryCode'
import { normalizeDiscoveryCode, validDiscoveryCode } from '../discovery/code'
import { treasureStatusLabel } from '../discovery/status'

const safeErrors = new Set([
  'Select a public search zone and a private hiding point.',
  'Check the title, story, clues and expiry.',
  'The private point must be inside the zone and over 1 m from its center.',
  'Choose an approved building and floor.', 'Confirm safe placement before publishing.',
  'Unable to claim. Check the code and availability.', 'Too many attempts. Try again later.',
  'Upload interrupted. Check your connection and retry.', 'Upload limit reached. Try again later.',
  'Image upload failed. Check the image and retry.', 'Invalid or unapproved placement',
  'Campus placement policy is not approved', 'Active treasure limit reached', 'Publication limit reached',
  'Upload cancelled.',
])
const failure = (e: unknown) => e instanceof Error && safeErrors.has(e.message)
  ? e.message : 'The request could not be completed. Check your connection and retry.'

export function LiveCreation() {
  const { treasures, account } = useDemo(), live = useLive(), [params] = useSearchParams()
  if (live.campus?.id === ownerLabId && !live.canPublish) return <Screen title="Hide a treasure">
    <p>This test account has explorer access only.</p><ActionLink to="/explore">Return to explore</ActionLink></Screen>
  const editId = params.get('edit'), existing = treasures.find(t => t.id === editId && t.creatorId === account?.id && t.status === 'Active' && !t.hidden)
  if (editId) return existing ? <LiveEdit id={existing.id} /> : <Screen title="Edit treasure"><p>Treasure cannot be edited.</p><ActionLink to="/my-treasures">My treasures</ActionLink></Screen>
  return <NewTreasure key={live.campus?.id} />
}

function NewTreasure() {
  const imageUpload = useImageUpload()
  const live = useLive(), { pathname } = useLocation(), navigate = useNavigate()
  const step = pathname.endsWith('/location') ? 2 : pathname.endsWith('/review') ? 3 : 1
  const uid = live.session?.user.id, campusId = live.campus?.id
  const [restored] = useState(() => readIndoorDraft(uid, campusId))
  const [savePending, setSavePending] = useState(!!restored)
  const [draft, setDraft] = useState<Draft>(() => restored?.draft ?? ({ title: '', category: 'Letters', story: '', clues: [''],
    difficulty: 'Moderate', anonymous: false, image: '', place: live.campus?.id === ownerLabId
      ? { ...defaultPlace(), center: [0, 0] } : defaultPlace(), expires: Date.now() + 30 * 86400000 }))
  const [privatePoint, setPrivatePoint] = useState<LngLat>(), [focusPoint, setFocusPoint] = useState<LngLat>()
  const [preview, setPreview] = useState<{ key: string; id: string; center: LngLat; radius: number }>()
  const [locationMessage, setLocationMessage] = useState(''), [confirmed, setConfirmed] = useState(false)
  const [previewFailed, setPreviewFailed] = useState(false), [previewAttempt, setPreviewAttempt] = useState(0)
  const [customFloor, setCustomFloor] = useState(restored?.customFloor ?? false)
  const [buildingText, setBuildingText] = useState(restored?.buildingText || live.names.buildings.find(b => b.id === restored?.draft.place.building)?.name || '')
  const [floorText, setFloorText] = useState(restored?.floorText ?? '')
  const [floorChoice, setFloorChoice] = useState(() => restored?.customFloor ? 'other' :
    live.names.floors.find(f => f.id === restored?.draft.place.floor)?.label ??
    (restored?.draft.place.floor?.replace(/^request:/, '') || 'Ground'))
  const [requestMessage, setRequestMessage] = useState(restored ? 'Draft restored. Approved locations refresh automatically.' : '')
  const [safe, setSafe] = useState(false), [switching, setSwitching] = useState(false)
  const [confirmClaim, setConfirmClaim] = useState(restored?.confirmClaim ?? false), [error, setError] = useState('')
  const [durationDays, setDurationDays] = useState(() => restored && restored.draft.expires <= Date.now() ? 0 :
    [7, 14, 30].includes(restored?.durationDays ?? 0) ? restored!.durationDays : 30)
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(0)
  const [requestId] = useState(() => crypto.randomUUID())
  const uploaded = useRef<{ image: string; id: string } | null>(null)
  const inFlight = useRef(false)
  const patch = (change: Partial<Draft>) => { setDraft(d => ({ ...d, ...change })); setError('') }
  const place = (change: Partial<Draft['place']>) => patch({ place: { ...draft.place, ...change } })
  const building = live.names.buildings.find(b => b.name.trim().toLowerCase() === buildingText.trim().toLowerCase())
  const floors = live.names.floors.filter(f => f.building_id === building?.id)
  const floorLabel = (customFloor ? floorText : floorChoice).trim()
  const knownFloor = floors.find(f => f.label.trim().toLowerCase() === floorLabel.toLowerCase())
  const inLab = campusId === ownerLabId
  const indoorAuthorized = inLab || !!building && !!knownFloor
  const standardFloors = ['Ground', ...Array.from({ length: 12 }, (_, i) => `Floor ${i + 1}`)]
  const previewKey = privatePoint ? `${privatePoint.join(',')}:${draft.place.radius}` : ''
  const activePreview = preview?.key === previewKey ? preview : undefined
  useEffect(() => {
    if (savePending && uid && campusId && draft.place.mode === 'indoor') {
      const saved = saveIndoorDraft(uid, campusId, { draft: { ...draft, place: { ...draft.place,
        building: building?.id ?? '', floor: customFloor ? floorText : floorChoice } },
        buildingText, floorText, customFloor, confirmClaim, durationDays, savedAt: Date.now() })
      if (!saved) queueMicrotask(() => setRequestMessage('This browser could not save the draft. Keep this tab open while you wait.'))
    }
  }, [savePending, uid, campusId, draft, buildingText, floorText, floorChoice, customFloor, building?.id, confirmClaim, durationDays])
  useEffect(() => {
    if (step !== 2 || draft.place.mode !== 'outdoor' || !privatePoint || !live.campus || !live.canPublish || activePreview) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      setLocationMessage('Preparing search area…'); setPreviewFailed(false)
      void live.backend.treasures.previewZone(live.campus!.id, privatePoint, draft.place.radius).then(result => {
        if (cancelled) return
        if (!result) { setPreviewFailed(true); setLocationMessage('This area cannot be used. Move the pin or choose a smaller radius.'); return }
        setPreview({ ...result, key: previewKey }); setLocationMessage('')
      }).catch((err: unknown) => {
        if (cancelled) return
        const reason = err instanceof Error ? err.message : ''
        const messages: Record<string, string> = {
          'location:membership_required': 'Verified campus membership is required.',
          'location:explorer_only': 'This account has explorer access only.',
          'location:campus_pending': 'Campus placement approval is pending.',
          'location:outside_boundary': 'The pin is outside the approved campus boundary.',
          'location:outside_approved_area': 'The pin is outside an approved placement area.',
          'location:rate_limited': 'Search-area preview limit reached. Try again later.',
          'location:zone_unavailable': 'A private search area cannot fit here. Move the pin or reduce the radius.',
        }
        setPreviewFailed(true); setLocationMessage(messages[reason] ?? 'Search-area validation is unavailable. Try again.')
      })
    }, 650)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [step, draft.place.mode, draft.place.radius, privatePoint, live.campus, live.canPublish, live.backend, previewKey, activePreview, previewAttempt])
  function selectPoint(p: LngLat) {
    if (!validPosition(p)) return
    setPrivatePoint(p); setConfirmed(false); setLocationMessage(''); setPreviewFailed(false); setSafe(false)
  }
  async function locateOnDevice() {
    setLocationMessage('Waiting for your location…')
    try {
      const fix = await currentPosition(), p: LngLat = [fix.coords.longitude, fix.coords.latitude]
      if (!validPosition(p)) throw new Error('Location is unavailable.')
      if (live.campus?.id === ownerLabId && (p[0] < ownerLabBounds[0][0] || p[0] > ownerLabBounds[1][0] ||
        p[1] < ownerLabBounds[0][1] || p[1] > ownerLabBounds[1][1])) throw new Error('Use Test Location for the fictional campus.')
      selectPoint(p); setFocusPoint(p)
      if (fix.coords.accuracy > 50) setLocationMessage(`Device estimate ±${Math.round(fix.coords.accuracy)} m. Adjust the pin if needed.`)
    } catch (err) { setLocationMessage(err instanceof Error ? err.message : 'Location is unavailable.') }
  }
  function changeLocation() { setConfirmed(false); setSafe(false); setRequestMessage('') }
  async function requestPlace() {
    if (!live.campus) return
    const name = buildingText.trim()
    if (name.length < 2 || !floorLabel) { setRequestMessage('Enter a building and floor first.'); return }
    try {
      const result = await live.backend.moderation.requestPlace(live.campus.id, name, floorLabel)
      if (result === 'pending') setSavePending(true)
      if (result === 'approved') await live.refresh()
      setRequestMessage(result === 'pending' ? 'Awaiting administrator review. This draft will refresh automatically after approval.' :
        result === 'approved' ? 'Location approved. The directory has been refreshed.' :
        result === 'rejected' ? 'This location was rejected. Choose another approved public location.' : 'Request unavailable. Try again later.')
    } catch { setRequestMessage('Request could not be submitted. Try again.') }
  }
  async function switchMode() {
    if (switching) return
    if ((draft.title || draft.story || buildingText || privatePoint) && !window.confirm('Switch campus mode? This unfinished draft will be left behind unless it was saved for review.')) return
    setSwitching(true); setError('')
    try {
      if (inLab) live.selectCampus(homeCampusId)
      else {
        const id = live.campuses.some(c => c.id === ownerLabId) ? ownerLabId : await ownerLab.enter()
        await live.refresh(); live.selectCampus(id)
      }
      navigate('/hide', { replace: true })
    } catch { setError('Test lab access is unavailable for this account.') }
    finally { setSwitching(false) }
  }
  function validate() {
    const parsed = draftSchema.safeParse({ ...draft, clues: draft.clues.map(c => c.trim()).filter(Boolean) })
    if (!parsed.success) throw new Error('Check the title, story, clues and expiry.')
  }
  async function submit(e: FormEvent) {
    e.preventDefault(); if (inFlight.current) return
    setError('')
    try {
      validate()
      if (step === 1) { navigate('/hide/location'); return }
      if (draft.place.mode === 'outdoor') {
        if (!activePreview || !privatePoint) { setError('Choose a location with a valid search area.'); return }
      } else if (buildingText.trim().length < 2 || !floorLabel) {
        setError('Enter a building name and floor.'); return
      } else if (!indoorAuthorized) {
        setError('This building and floor require placement approval.'); return
      }
      if (step === 2 && !confirmed) { setConfirmed(true); return }
      if (step === 2) { navigate('/hide/review'); return }
      if (!live.canPublish || !safe || !live.session || !live.campus) throw new Error('Confirm safe placement before publishing.')
      inFlight.current = true; setBusy(true); setProgress(0)
      let photo: string | undefined
      if (draft.image) {
        if (uploaded.current?.image === draft.image) photo = uploaded.current.id
        else {
          photo = await imageUpload.upload('treasure-photos', draft.image, live.session, setProgress)
          uploaded.current = { image: draft.image, id: photo }
        }
      }
      const common = { title: draft.title.trim(), description: draft.story.trim(), category: draft.category,
        difficulty: draft.difficulty, anonymous: draft.anonymous, expires_at: new Date(draft.expires).toISOString(),
        safe_placement_confirmed: true as const, clues: draft.clues.map(c => c.trim()).filter(Boolean),
        photo_id: photo, requires_confirmation: confirmClaim, discovery_code_version: 2 as const }
      const input: TreasureInput = draft.place.mode === 'outdoor'
        ? { ...common, placement_type: 'outdoor', zone_preview_id: activePreview!.id }
        : { ...common, placement_type: 'indoor', building_name: buildingText.trim(), floor_label: floorLabel,
          indoor_area: draft.place.room || undefined, indoor_description: draft.place.description || undefined }
      const result = await live.backend.treasures.publishOnce(live.campus.id, requestId, input)
      clearIndoorDraft(uid, campusId)
      live.setPublication({ id: result.id, code: result.discoveryCode })
      await live.refresh()
      navigate('/publish-confirmation', { replace: true })
    } catch (err) {
      if (err instanceof Error && err.message === 'Location preview expired') {
        setPreview(undefined); setConfirmed(false); navigate('/hide/location'); setLocationMessage('Refresh the search area and confirm it again.')
      } else setError(failure(err))
    }
    finally { inFlight.current = false; setBusy(false) }
  }
  return <Screen title={step === 1 ? 'Hide a treasure' : step === 2 ? 'Select location' : 'Review & publish'}
    step={step} back={step === 1 ? '/explore' : step === 2 ? '/hide' : '/hide/location'}
    action={<Button type="submit" form="live-create" className="full" disabled={busy || step > 1 && (!live.canPublish ||
      (draft.place.mode === 'outdoor' ? !activePreview : !indoorAuthorized || buildingText.trim().length < 2 || !floorLabel)) ||
      step === 3 && !safe}>
      {busy ? `Publishing… ${progress}%` : step === 1 ? 'Continue to location →' : step === 2 ? confirmed ? 'Review Treasure' : 'Confirm Location' : 'Publish Treasure'}</Button>}>
    <form id="live-create" className="form-stack" onSubmit={submit}>
      <div className="outlined" role="status">
        <strong>{inLab ? 'Publishing in the owner test lab' : `${live.campus?.name ?? 'Campus'} · Real campus mode`}</strong>
        {!live.canPublish && <p className="muted">{live.publishReason === 'explorer_only' ? 'This account has explorer access only.' :
          live.publishReason === 'membership_required' || !live.member ? 'Verified creator membership is required to publish.' :
          'Campus geography and placement policy are awaiting approval. Real campus publishing is disabled.'}</p>}
        {(inLab && live.campuses.some(c => c.id === homeCampusId) || !inLab && (live.admin || live.campuses.some(c => c.id === ownerLabId))) &&
          <Button variant="secondary" disabled={switching} onClick={() => void switchMode()}>{inLab ? 'Return to real campus' : 'Open owner test lab'}</Button>}
      </div>
      {step === 1 && restored && <div><p role="status">Your pending indoor draft was restored on this device.</p>
        <Button variant="secondary" onClick={() => {
          if (window.confirm('Discard this saved draft?')) { clearIndoorDraft(uid, campusId); setSavePending(false); navigate('/explore') }
        }}>Discard saved draft</Button></div>}
      {step === 1 && <>
        <PhotoPicker value={draft.image} onChange={image => patch({ image })} />
        <Field label="Title" value={draft.title} minLength={3} maxLength={80} required onChange={e => patch({ title: e.target.value })} />
        <div className="two-col"><label className="field">Category<select value={draft.category} onChange={e => patch({ category: e.target.value as Category })}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
          <label className="field">Difficulty<select value={draft.difficulty} onChange={e => patch({ difficulty: e.target.value as Difficulty })}>{difficulties.map(d => <option key={d}>{d}</option>)}</select></label></div>
        <label className="field">Story<textarea value={draft.story} minLength={10} maxLength={1000} required onChange={e => patch({ story: e.target.value })} /></label>
        {draft.clues.map((clue, i) => <Field key={i} label={`Field clue ${i + 1}`} value={clue} maxLength={200} onChange={e => patch({ clues: draft.clues.map((c, n) => n === i ? e.target.value : c) })} />)}
        <Button variant="secondary" disabled={draft.clues.length >= 5} onClick={() => patch({ clues: [...draft.clues, ''] })}>Add clue</Button>
        <label className="check-row"><input type="checkbox" checked={draft.anonymous} onChange={e => patch({ anonymous: e.target.checked })} /> Hide creator name</label>
        <label className="check-row"><input type="checkbox" checked={confirmClaim} onChange={e => setConfirmClaim(e.target.checked)} /> Require creator confirmation of claims</label>
        <label className="field">Active duration<select value={durationDays} onChange={e => {
          const days = Number(e.target.value); setDurationDays(days); patch({ expires: Date.now() + days * 86400000 })
        }}>
          {durationDays === 0 && <option value={0} disabled>Choose a new duration</option>}
          {[7, 14, 30].map(n => <option key={n} value={n}>{n} days</option>)}</select></label>
      </>}
      {step === 2 && <>
        <div className="segmented">{(['outdoor', 'indoor'] as const).map(mode => <Button key={mode} variant={draft.place.mode === mode ? 'primary' : 'ghost'} onClick={() => { changeLocation(); place({ mode }) }}>{mode === 'outdoor' ? 'Outdoor' : 'Indoor'}</Button>)}</div>
        {draft.place.mode === 'outdoor' ? <>
          <p className="muted">Tap where you plan to hide the treasure, or use your location. Seekers will see the surrounding search area.</p>
          <div className="location-map"><GeographicMap treasures={[]} selected={null} onSelect={() => {}}
            placement={{ center: activePreview?.center ?? privatePoint ?? (inLab ? [0, 0] : draft.place.center),
              radius: draft.place.radius, privatePoint, showZone: !!privatePoint, provisional: !activePreview }} focusPoint={focusPoint} onPlace={selectPoint} /></div>
          <Button variant="secondary" onClick={() => void locateOnDevice()}>Use My Location</Button>
          <div className="muted" role="status">
            {privatePoint && !activePreview && <p>Provisional preview · visible only to you until the server validates the public search area.</p>}
            {locationMessage || (activePreview ? 'Validated public search area ready for review.' : !privatePoint ? 'Choose a hiding spot on the map.' : '')}
          </div>
          {previewFailed && live.canPublish && <Button variant="secondary" onClick={() => { setPreviewFailed(false); setPreviewAttempt(n => n + 1) }}>Retry validation</Button>}
          <label className="field">Search radius · {draft.place.radius} m<input type="range" min="5" max="100" value={draft.place.radius} onChange={e => {
            changeLocation(); setLocationMessage(''); setPreviewFailed(false); place({ radius: Number(e.target.value) })
          }} /></label>
          <p className="muted">25–50 m is a good starting range.</p>
        </> : <>
          <Field label="Building name" list="verified-buildings" value={buildingText} maxLength={100} onChange={e => {
            changeLocation(); setBuildingText(e.target.value); setRequestMessage('')
          }} />
          <datalist id="verified-buildings">{live.names.buildings.map(b => <option key={b.id} value={b.name} />)}</datalist>
          <p className="muted">{inLab ? 'Fictional building names are accepted in the isolated test lab.' :
            building ? 'Known building. Placement approval also requires an approved floor.' : 'Enter a building name or choose a verified suggestion.'}</p>
          <label className="field">Floor<select aria-label="Floor" value={customFloor ? 'other' : floorChoice} onChange={e => {
            changeLocation(); setRequestMessage(''); setCustomFloor(e.target.value === 'other'); setFloorChoice(e.target.value)
          }}>
            {standardFloors.map(f => <option key={f} value={f}>{f}</option>)}
            <option value="other">Other Floor or Level</option></select></label>
          {customFloor && <Field label="Floor or level name" value={floorText} maxLength={60} onChange={e => { changeLocation(); setRequestMessage(''); setFloorText(e.target.value) }} />}
          <Field label="Permitted room or area (optional)" value={draft.place.room} maxLength={100} onChange={e => { changeLocation(); place({ room: e.target.value }) }} />
          <label className="field">Additional location description (optional)<textarea maxLength={300} value={draft.place.description ?? ''}
            onChange={e => { changeLocation(); place({ description: e.target.value }) }} /></label>
          {!inLab && !indoorAuthorized && <><Button variant="secondary" disabled={buildingText.trim().length < 2 || !floorLabel}
            onClick={() => void requestPlace()}>Request placement approval</Button>
            <p className="muted" role="status">{requestMessage || 'New building and floor names need placement approval. Map coordinates can be verified separately.'}</p>
            {savePending && <p className="muted">Your draft is saved in this browser for 7 days. Approved locations refresh automatically.</p>}</>}
          {!inLab && indoorAuthorized && <p className="muted" role="status">Building and floor approved for placement. Unmapped buildings appear in the list.</p>}
        </>}
        {confirmed && <p role="status">Location confirmed. Continue to review your treasure.</p>}
      </>}
      {step === 3 && <>
        <div className="photo-preview"><img src={draft.image || '/artworks/placeholder.svg'} alt="" /><span><small className="accent">{draft.category} · {draft.difficulty}</small><strong>{draft.title}</strong></span></div>
        <p>{draft.story}</p><p className="muted">{draft.place.mode === 'outdoor' ? `Outdoor · ${draft.place.radius} m search zone` : `${buildingText.trim()} · ${floorLabel}`}</p>
        <div className="review-facts"><strong>Publication details</strong>
          <p>{draft.difficulty} · {draft.anonymous ? 'Anonymous creator' : 'Creator credited'}</p>
          <p>Expires {new Date(draft.expires).toLocaleDateString()} · {confirmClaim ? 'Creator confirms claims' : 'Code confirms claims'}</p>
          <div><strong>Field clues</strong>{draft.clues.filter(c => c.trim()).map((c, i) => <p key={i}>{i + 1}. {c}</p>)}</div>
          {draft.place.mode === 'indoor' && draft.place.room && <p>Permitted room · {draft.place.room}</p>}
          {draft.place.mode === 'indoor' && draft.place.description && <p>{draft.place.description}</p>}
          <Link className="row-link" to="/hide">Edit story and settings</Link>
          <Link className="row-link" to="/hide/location">Edit location</Link>
        </div>
        <p className="muted">Use a safe public area. Keep paths clear and avoid restricted spaces.</p>
        <p>Record the discovery code shown after publishing and place it with the treasure.</p>
        <label className="check-row"><input type="checkbox" checked={safe} onChange={e => setSafe(e.target.checked)} /> Safe, publicly accessible placement confirmed</label>
      </>}
      <ErrorMessage>{error}</ErrorMessage>
      {imageUpload.uploading && <><p role="status">{imageUpload.retryMessage || 'Uploading photograph…'}</p>
        <Button variant="secondary" onClick={imageUpload.cancel}>Cancel upload</Button></>}
    </form>
  </Screen>
}

function LiveEdit({ id }: { id: string }) {
  const live = useLive(), { treasures } = useDemo(), navigate = useNavigate()
  const item = treasures.find(t => t.id === id)!
  const [title, setTitle] = useState(item.title), [story, setStory] = useState(item.story)
  const [clues, setClues] = useState(item.clues), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault(); if (busy) return
    const parsed = draftSchema.safeParse({ ...item, title, story, clues })
    if (!parsed.success) { setError('Check the title, story and clues.'); return }
    setBusy(true)
    try { await live.backend.treasures.edit(id, title.trim(), story.trim(), clues.map(c => c.trim())); await live.refresh(); navigate('/my-treasures') }
    catch { setError('Changes could not be saved. Try again.') } finally { setBusy(false) }
  }
  return <Screen title="Edit treasure" back="/my-treasures" action={<Button type="submit" form="edit-live" disabled={busy}>Save changes</Button>}>
    <form className="form-stack" id="edit-live" onSubmit={save}>
      <Field label="Title" value={title} maxLength={80} onChange={e => setTitle(e.target.value)} required />
      <label className="field">Story<textarea value={story} maxLength={1000} onChange={e => setStory(e.target.value)} required /></label>
      {clues.map((c, i) => <Field key={i} label={`Field clue ${i + 1}`} value={c} maxLength={200} onChange={e => setClues(clues.map((x, n) => n === i ? e.target.value : x))} />)}
      <Button variant="secondary" disabled={clues.length >= 5} onClick={() => setClues([...clues, ''])}>Add clue</Button>
      <ErrorMessage>{error}</ErrorMessage>
    </form>
  </Screen>
}

export function LiveReport() {
  const { id } = useParams(), live = useLive()
  const [reason, setReason] = useState<'safety' | 'missing' | 'privacy' | 'abuse' | 'other'>('safety')
  const [details, setDetails] = useState(''), [error, setError] = useState(''), [done, setDone] = useState(false), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!id || busy) return
    setBusy(true); setError('')
    try { const result = await live.backend.moderation.report(id, reason, details); if (!result) throw new Error(); setDone(true) }
    catch { setError('Report could not be submitted. You may already have an open report or have reached the limit.') }
    finally { setBusy(false) }
  }
  if (done) return <p role="status">Report submitted for review.</p>
  return <form className="form-stack" onSubmit={submit}>
    <label className="field">Reason<select value={reason} onChange={e => setReason(e.target.value as typeof reason)}>
      {([['safety', 'Safety concern'], ['missing', 'Missing item'], ['privacy', 'Privacy concern'], ['abuse', 'Abuse'], ['other', 'Other']] as const).map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
    <label className="field">Details (optional)<textarea maxLength={500} value={details} onChange={e => setDetails(e.target.value)} /></label>
    <ErrorMessage>{error}</ErrorMessage><Button type="submit" disabled={busy}>Submit report</Button>
  </form>
}

export function LiveClaim() {
  const imageUpload = useImageUpload()
  const { id } = useParams(), { treasures, account, now } = useDemo(), live = useLive(), navigate = useNavigate()
  const t = treasures.find(x => x.id === id)
  const [code, setCode] = useState(''), [proof, setProof] = useState(''), [error, setError] = useState('')
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(0)
  const uploaded = useRef<{ image: string; id: string } | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault(); if (!id || busy || !live.session) return
    if (!validDiscoveryCode(code)) { setError('Enter the 8-character code or the older 32-character code.'); return }
    setBusy(true); setError('')
    try {
      let proofId: string | undefined
      if (proof) {
        if (uploaded.current?.image === proof) proofId = uploaded.current.id
        else { proofId = await imageUpload.upload('discovery-proofs', proof, live.session, setProgress); uploaded.current = { image: proof, id: proofId } }
      }
      const result = await live.backend.discovery.claim(id, normalizeDiscoveryCode(code), proofId)
        if (!result.ok) {
          setError(result.error === 'Try again later' ? 'Too many attempts. Try again later.' :
            'The code could not be verified, or the treasure is already discovered, expired or unavailable. Check the code and listing.')
          await live.refresh(); return
        }
      setCode(''); await live.refresh()
      navigate('/discovery/success', { replace: true, state: { id, status: result.status } })
    } catch (err) { setError(failure(err)) } finally { setBusy(false) }
  }
  if (!t || t.status !== 'Active' || t.expires <= now || t.pendingDiscovery || t.creatorId === account?.id) return <Screen title="Claim treasure"><p>{t ? treasureStatusLabel(t, now) : 'Treasure unavailable'}.</p><ActionLink to="/explore">Return to explore</ActionLink></Screen>
  return <Screen title="Claim treasure" back={`/treasures/${t.id}`} action={<Button type="submit" form="live-claim" className="full" disabled={busy}>{busy ? 'Verifying…' : 'Verify & claim'}</Button>}>
    <ArtworkRow treasure={t} /><form id="live-claim" className="form-stack" onSubmit={submit}>
      <DiscoveryCodeInput value={code} onChange={setCode} />
      {t.requiresConfirmation && <p className="muted">The creator will review your claim. Your discovery is confirmed after they approve it.</p>}
      <PhotoPicker value={proof} onChange={setProof} label="Proof photograph (optional)" />
      {busy && <p role="status">Uploading or verifying · {progress}%</p>}<ErrorMessage>{error}</ErrorMessage>
      {imageUpload.uploading && <><p role="status">{imageUpload.retryMessage || 'Uploading photograph…'}</p>
        <Button variant="secondary" onClick={imageUpload.cancel}>Cancel upload</Button></>}
    </form>
  </Screen>
}

export function LiveSuccess() {
  const { state } = useLocation()
  return <Screen title="Discovery recorded" action={<ActionLink to="/archive?mine=1">View in Archive</ActionLink>}>
    {state?.status === 'confirmed' ? <><h1>Discovered and archived.</h1><p role="status">Your claim was confirmed.</p></>
      : state?.status === 'pending' ? <><h1>Awaiting confirmation</h1><p role="status">The creator must review your claim.</p></>
        : <p>No recent discovery.</p>}
    <ActionLink to="/explore">Return to explore</ActionLink>
  </Screen>
}

export function LivePublication() {
  const live = useLive(), { treasures } = useDemo()
  const t = treasures.find(x => x.id === live.publication?.id)
  return <Screen title="Publish confirmation">
    {live.publication ? <><h1>Treasure published.</h1><DiscoveryCodeCard code={live.publication.code} />
      {t && <ArtworkRow treasure={t} />}<ActionLink to={`/treasures/${live.publication.id}`}>View Treasure</ActionLink></>
      : <p>The code is no longer available in this session.</p>}
    <ActionLink to="/explore">Return to explore</ActionLink>
  </Screen>
}

export function LiveMyTreasures() {
  const live = useLive(), { treasures, account, now } = useDemo()
  const [filter, setFilter] = useState<Status | 'Removed'>('Active'), [error, setError] = useState('')
  const own = treasures.filter(t => t.creatorId === account?.id)
  const items = own.filter(t => filter === 'Removed' ? t.hidden : !t.hidden && t.status === filter)
  const change = useMutation({ mutationFn: ({ id, state }: { id: string; state: 'missing' | 'expired' }) => live.backend.treasures.changeState(id, state),
    onSuccess: () => live.refresh(), onError: () => setError('Update failed. Please retry.'), gcTime: 0 })
  return <Screen title="My treasures" back="/profile" action={<ActionLink to="/hide">Hide a treasure</ActionLink>}>
    <div className="chips">{[...statuses, 'Removed' as const].map(s => <Button key={s} variant={filter === s ? 'primary' : 'secondary'} onClick={() => setFilter(s)}>{s === 'Active' ? 'Available' : s === 'Claimed' ? 'Discovered' : s}</Button>)}</div>
    <ErrorMessage>{error}</ErrorMessage>
    {items.map(t => <article className="outlined management-card" key={t.id}><ArtworkRow treasure={t} />
      <p className="muted">{t.hidden ? 'Removed by moderation' : treasureStatusLabel(t, now)} · {t.place.mode === 'outdoor' ? `${t.place.radius} m search zone` : `${t.place.building} · Floor ${t.place.floor}`}</p>
      <div className="chips"><Link className="button button-secondary" to={`/treasures/${t.id}`}>View listing</Link>
        {live.campus?.id === ownerLabId && live.admin && <ConfirmAction label="Delete test treasure"
          title="Delete this test treasure?" description="The test listing, claims and associated unshared images will be removed."
          action={async () => {
            const pending = await ownerLab.remove(t.id)
            await live.refresh()
            if (pending) setError('Listing removed. Image cleanup is queued for a later retry.')
          }} />}
        {t.status === 'Active' && !t.hidden && <>
          <Link className="button button-secondary" to={`/hide?edit=${t.id}`}>Edit</Link>
          {(['missing', 'expired'] as const).map(state => <Overlay key={state} title={`Mark as ${state}`} trigger={<Button variant="secondary">Mark {state}</Button>}>
            <p>Remove this treasure from active discovery?</p><Button variant="danger" disabled={change.isPending} onClick={() => { setError(''); change.mutate({ id: t.id, state }) }}>Confirm</Button>
          </Overlay>)}
        </>}
      </div>{t.status === 'Active' && !t.hidden && <PendingClaims id={t.id} pending={!!t.pendingDiscovery} />}</article>)}
    {!items.length && <p role="status">No {filter.toLowerCase()} treasures.</p>}
    {live.hasMore && <Button variant="secondary" disabled={live.loadingMore} onClick={live.loadMore}>Load more</Button>}
  </Screen>
}

export function LiveArchive() {
  const live = useLive(), { treasures } = useDemo(), [params] = useSearchParams()
  const pending = params.get('mine') === '1' ? treasures.filter(t =>
    ['pending', 'rejected'].includes(live.claimStatuses[t.id] ?? '')) : []
  return <Archive hasPending={pending.length > 0} extra={pending.map(t => <article className="archive-entry" key={t.id}>
    <ArtworkRow treasure={t} /><p>{live.claimStatuses[t.id] === 'pending' ? 'Discovery awaiting confirmation' : 'Claim rejected'}</p>
  </article>)} more={live.hasMore && <Button variant="secondary" disabled={live.loadingMore} onClick={live.loadMore}>Load more</Button>} />
}

function PendingClaims({ id, pending }: { id: string; pending: boolean }) {
  const live = useLive(), [open, setOpen] = useState(false), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const claims = useQuery({ queryKey: ['live', live.session?.user.id, 'pending', id], queryFn: () => live.backend.discovery.pending(id), enabled: open })
  async function confirm(claim: string, accept: boolean) {
    if (busy) return
    setBusy(true)
    try { await live.backend.discovery.confirm(claim, accept); await live.refresh() } catch { setError('Review failed.') } finally { setBusy(false) }
  }
  return <>{pending && <p role="status">A discovery needs your confirmation. Review the claim below.</p>}
    <Button variant={pending ? 'secondary' : 'ghost'} onClick={() => setOpen(!open)} aria-expanded={open}>Review pending claims</Button>
    {open && <>{claims.isPending && <p role="status">Loading claims…</p>}{claims.error && <ErrorMessage>Unable to load claims.</ErrorMessage>}
      {claims.data?.map(c => <div className="outlined" key={c.id}><p>Claim · {new Date(c.created_at).toLocaleDateString()}</p>
        {c.proof_id && <ProofImage id={c.proof_id} />}
        <div className="chips"><Button disabled={busy} onClick={() => void confirm(c.id, true)}>Confirm</Button>
          <Button variant="secondary" disabled={busy} onClick={() => void confirm(c.id, false)}>Reject</Button></div></div>)}
      {claims.data?.length === 0 && <p>No pending claims.</p>}<ErrorMessage>{error}</ErrorMessage></>}
  </>
}
function ProofImage({ id }: { id: string }) {
  const live = useLive()
  const image = useQuery({ queryKey: ['live', live.session?.user.id, 'proof', id], queryFn: () => live.backend.images.access(id), gcTime: 0, staleTime: 30_000 })
  const [source, setSource] = useState(''), [failed, setFailed] = useState(false)
  const url = image.data?.url
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    let objectUrl: string | undefined
    fetch(url, { cache: 'no-store', credentials: 'omit', signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error(); return response.blob() })
      .then(blob => { if (!controller.signal.aborted) { objectUrl = URL.createObjectURL(blob); setSource(objectUrl) } })
      .catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [url])
  return source ? <img className="screen-hero" src={source} alt="Private discovery proof" /> :
    <p>{image.error || failed ? 'Proof unavailable.' : 'Loading proof…'}</p>
}
