import { useState } from 'react'
import { Button } from '../../components/ui'
import { ErrorMessage } from '../../components/Screen'
import { GeographicMap } from '../explore/GeographicMap'
import { ownerLab } from '../../services/owner-lab'
import { useLive } from '../../services/live/LiveProvider'
import type { LngLat } from '../../geo/geometry'
import { ownerLabId } from '../../geo/owner-lab'

export function LabBuildingCreator({ name, onCreated, onCancel }: { name: string; onCreated: (id: string) => void; onCancel: () => void }) {
  const live = useLive(), [point, setPoint] = useState<LngLat>()
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  if (!live.admin || live.campus?.id !== ownerLabId) return null
  async function create() {
    if (!point || name.trim().length < 2 || busy) return
    setBusy(true); setError('')
    try {
      const id = await ownerLab.createBuilding(name.trim(), point)
      await live.refresh(); onCreated(id)
    } catch (e) { setError(e instanceof Error ? e.message : 'Building could not be created.') }
    finally { setBusy(false) }
  }
  return <section className="form-stack" aria-label="Create fictional building">
    <h2>Add a fictional building</h2>
    <p className="muted">Place its marker on the synthetic test map. This creates a lab-only building with Ground through Floor 12.</p>
    <div className="location-map"><GeographicMap treasures={[]} selected={null} onSelect={() => {}}
      placement={{ center: [0, 0], radius: 30, privatePoint: point, showZone: false, pinLabel: 'Move building marker with arrow keys' }}
      onPlace={setPoint} /></div>
    <p role="status" className="muted">{point ? 'Building marker selected.' : 'Tap the map to place the building marker.'}</p>
    <ErrorMessage>{error}</ErrorMessage>
    <div className="chips"><Button disabled={busy || !point || name.trim().length < 2} onClick={() => void create()}>
      {busy ? 'Creating…' : 'Create test building'}</Button><Button variant="secondary" disabled={busy} onClick={onCancel}>Cancel</Button></div>
  </section>
}
