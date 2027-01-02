import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SlidersHorizontal, X, Search, ArrowUpDown, ChevronDown, ChevronUp } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { Button, Overlay } from '../../components/ui'
import { useDemo } from '../../demo/context'
import { categories } from '../../demo/store'
import { GeographicMap } from './GeographicMap'
import { useGeolocation } from '../../geo/location'
import { distance } from '../../geo/geometry'
import { treasureStatusLabel } from '../discovery/status'

export function Explore({ list = false, accessNotice }: { list?: boolean; accessNotice?: ReactNode }) {
  const { treasures, now, mode, campusName, guest, proximityChecked, ownerLab } = useDemo()
  const [params, setParams] = useSearchParams()
  const [selectedId, select] = useState<string | null>(null)
  const [closed, setClosed] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const { fix } = useGeolocation()
  const meters = (center: [number, number]) => fix ? distance(fix.position, center) : Infinity
  const category = params.get('category') || 'All', query = params.get('q') || '', sort = params.get('sort') || 'nearest'
  const anonymous = params.get('anonymous') === '1'
  function change(key: string, value: string) {
    const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key)
    setParams(next, { replace: true }); setClosed(false)
  }
  const visible = useMemo(() => treasures.filter(t => !t.hidden && t.status === 'Active' && t.expires > now)
    .filter(t => (category === 'All' || t.category === category) && (!anonymous || t.anonymous) &&
    (t.title + ' ' + t.category).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) :
      fix ? distance(fix.position, a.place.center) - distance(fix.position, b.place.center) : 0),
  [treasures, now, category, query, sort, fix, anonymous])
  const mapped = useMemo(() => visible.filter(t => t.place.mode === 'outdoor' || t.place.buildingPosition), [visible])
  const unmapped = visible.length - mapped.length
  const selectTreasure = useCallback((t: typeof treasures[number]) => {
    select(t.id); setClosed(false); setCollapsed(false)
  }, [])
  const selected = closed ? null : mapped.find(t => t.id === selectedId) || mapped.find(t => t.id === 'terracotta') || mapped[0] || null
  const suffix = params.toString() ? '?' + params.toString() : ''
  return <main className="explore">
    <div className="explore-toolbar">
      <div className="campus-label"><strong>{campusName}</strong><small>{ownerLab ? 'Isolated test environment' : mode === 'demo' ? 'Vaddeswaram · Provisional' : guest ? proximityChecked ? 'Proximity checked' : 'Access pending' : 'Verified membership'}</small></div>
      <Overlay title="Filter treasures" sheet trigger={<Button variant="secondary"><SlidersHorizontal size={16} /> Filter</Button>}>
        <div className="chips">{['All', ...categories].map(c => <Button key={c} variant={category === c ? 'primary' : 'secondary'} onClick={() => change('category', c)}>{c}</Button>)}</div>
        <Button variant="secondary" aria-pressed={anonymous} onClick={() => change('anonymous', anonymous ? '' : '1')}>Anonymous creators</Button>
        <label className="field">Search<input value={query} onChange={e => change('q', e.target.value)} placeholder="Title or category" /></label>
        <Dialog.Close asChild><Link className="button button-primary" to={'/explore/list' + suffix}>View results</Link></Dialog.Close>
      </Overlay>
      <div className="segmented"><Link className={!list ? 'chosen' : ''} to={'/explore' + suffix}>Map</Link><Link className={list ? 'chosen' : ''} to={'/explore/list' + suffix}>List</Link></div>
    </div>
    {accessNotice}
    {list ? <div className="list-view">
      <div className="list-tools"><label className="search-field"><Search size={18} /><input aria-label="Search treasures" placeholder="Search artworks or mediums..." value={query} onChange={e => change('q', e.target.value)} /></label>
        <label className="sort-control"><ArrowUpDown size={16} /><select aria-label="Sort treasures" value={sort} onChange={e => change('sort', e.target.value)}><option value="nearest">Nearest</option><option value="title">Title</option></select></label></div>
      <div className="chips">{['All', ...categories].map(c => <Button key={c} variant={category === c ? 'primary' : 'secondary'} onClick={() => change('category', c)}>{c}</Button>)}</div>
      <Button variant="secondary" aria-pressed={anonymous} onClick={() => change('anonymous', anonymous ? '' : '1')}>Anonymous creators</Button>
      <div className="list-items">{visible.map(t => <Link className="list-card" key={t.id} to={`/treasures/${t.id}`}>
        <img src={t.image} alt="" /><div><span className="accent">{t.category}</span><h3>{t.title}</h3><small>{t.place.mode === 'outdoor' ? `${t.place.radius} m search radius · Outdoor` : `${t.place.building} · ${t.place.floor}`}</small>{t.place.mode === 'indoor' && !t.place.buildingPosition && <small>Map position unavailable · {t.clues[0]}</small>}<small>{treasureStatusLabel(t, now)}</small></div><small>{fix && t.place.mode === 'outdoor' ? `~${Math.round(Math.max(0, meters(t.place.center) - t.place.radius))} m to zone` : '—'}</small>
      </Link>)}{!visible.length && <p role="status">No matching treasures. Change your filters to try again.</p>}</div>
    </div> : <div className="map-layout">
      <GeographicMap treasures={mapped} selected={selected} onSelect={selectTreasure} />
      {selected && <aside className="discovery-panel" data-collapsed={collapsed}>
        <div className="panel-head"><strong>{selected.place.mode === 'indoor' ? 'Selected building' : 'Selected search zone'}</strong><small>{visible.length} treasures in view</small>
          <button className="sheet-toggle" aria-label={collapsed ? 'Expand treasure preview' : 'Collapse treasure preview'}
            aria-expanded={!collapsed} aria-controls="treasure-preview" onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronUp size={20} /> : <ChevronDown size={20} />}</button>
          <button className="close-panel" aria-label="Close selected zone" onClick={() => setClosed(true)}><X size={20} /></button></div>
        <div className="sheet-content" id="treasure-preview" inert={collapsed}>
        <div className="sheet-inner">
        <div className="selected-card"><Link to={`/treasures/${selected.id}`} aria-label={`View ${selected.title}`}><img className="hero-art" src={selected.image} alt={selected.title} /></Link>
          <div className="card-meta"><span className="accent">{selected.category}</span><small>{selected.place.mode === 'indoor' ? `${selected.place.building} · ${selected.place.floor}` : `${fix ? `~${Math.round(Math.max(0, meters(selected.place.center) - selected.place.radius))} m to zone · ` : ''}${selected.place.radius} m radius`}</small></div>
          <h2><Link to={`/treasures/${selected.id}`}>{selected.title}</Link></h2><p>{selected.story}</p>
          {selected.pendingDiscovery && <p className="muted">{treasureStatusLabel(selected, now)}</p>}
          <Link className="button button-primary detail-link" to={`/treasures/${selected.id}`}>Open treasure details</Link>
        </div>
        <div className="other-zones"><small>Other treasures</small>
          {mapped.filter(t => t.id !== selected.id).map(t => <button className="zone-card" key={t.id} onClick={() => selectTreasure(t)}>
            <img src={t.image} alt="" /><span><strong>{t.title}</strong><small>{t.category} · {t.place.mode === 'indoor' ? t.place.building : `${t.place.radius} m radius`}</small></span>
          </button>)}
        </div>
        </div></div>
      </aside>}
      {!selected && <div className="reopen">{mapped.length ? <Button variant="secondary" onClick={() => setClosed(false)}>Show selected treasure</Button> : <span className="outlined">No mapped treasures. <Link to={'/explore/list' + suffix}>View list</Link></span>}</div>}
      {unmapped > 0 && <Link className="indoor-link" to={'/explore/list' + suffix}>{unmapped} indoor {unmapped === 1 ? 'treasure lacks' : 'treasures lack'} a verified map position · View list</Link>}
    </div>}
  </main>
}
