import { useGeolocation } from '../geo/location'

export function LocationSettings() {
  const { enabled, setEnabled } = useGeolocation()
  return <label className="settings-toggle"><span><strong>Device location</strong>
    <small>Use location while exploring to check campus proximity.</small></span>
    <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
  </label>
}
