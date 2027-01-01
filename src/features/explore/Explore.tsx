import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SlidersHorizontal, X, Search, ArrowUpDown } from 'lucide-react'
import { motion } from 'motion/react'
import { Button, Overlay } from '../../components/ui'
import { IllustrativeMap } from './IllustrativeMap'
import { treasures, type Treasure } from './data'

const categories = ['All', 'Ceramic', 'Print', 'Sculpture', 'Metalwork']
export function Explore({ list = false }: { list?: boolean }) {
  const [selected, select] = useState<Treasure | null>(treasures[0])
  const [params] = useSearchParams()
  const [category, setCategory] = useState(params.get('category') || 'All')
  const [query, setQuery] = useState('')
  const [nearest, setNearest] = useState(false)
  const visible = treasures.filter(t => (category === 'All' || t.category === category) &&
    t.title.toLowerCase().includes(query.toLowerCase())).sort((a, b) => nearest ? a.distance - b.distance : 0)
  const filter = <Overlay title="Filter treasures" sheet trigger={<Button variant="secondary"><SlidersHorizontal size={16} /> Filter</Button>}>
    <div className="chips">{categories.map(c => <Button key={c} variant={category === c ? 'primary' : 'secondary'} onClick={() => selectCategory(c)}>{c}</Button>)}</div>
    <p className="muted">Select a category to filter the list.</p>
    <Link className="button button-primary" to={`/explore/list?category=${encodeURIComponent(category)}`}>View filtered list</Link>
  </Overlay>
  function selectCategory(c: string) { setCategory(c); select(null) }
  return <div className="explore">
    <div className="explore-toolbar">
      <div className="campus-label"><strong>North Campus</strong><small>Illustrative map</small></div>
      {filter}
      <div className="segmented"><Link className={!list ? 'chosen' : ''} to="/explore">Map</Link><Link className={list ? 'chosen' : ''} to="/explore/list">List</Link></div>
    </div>
    {list ? <div className="list-view">
      <div className="list-tools"><label className="search-field"><Search size={18} /><input placeholder="Search artworks or mediums..." value={query} onChange={e => setQuery(e.target.value)} /></label>
        <Button variant="secondary" onClick={() => setNearest(!nearest)} aria-pressed={nearest}><ArrowUpDown size={16} /> Nearest</Button></div>
      <div className="chips">{categories.map(c => <Button key={c} variant={category === c ? 'primary' : 'secondary'} onClick={() => selectCategory(c)}>{c}</Button>)}</div>
      <div className="list-items">{visible.map(t => <Link className="list-card" key={t.id} to={`/treasures/${t.id}`}>
        <img src={t.image} alt="" /><div><span className="accent">{t.category}</span><h3>{t.title}</h3><small>{t.radius} m search radius · Outdoor</small></div><small>~{t.distance} m</small>
      </Link>)}{!visible.length && <p>No matching treasures.</p>}</div>
    </div> : <div className="map-layout">
      <IllustrativeMap selected={selected} onSelect={select} />
      {selected && <motion.aside className="discovery-panel" initial={false} animate={{ opacity: 1 }} transition={{ duration: 0.12 }}>
        <div className="panel-head"><strong>Selected search zone</strong><small>4 active nearby</small>
          <button className="close-panel" aria-label="Close selected zone" onClick={() => select(null)}><X size={20} /></button></div>
        <div className="selected-card">
          <img className="hero-art" src={selected.image} alt={selected.title} />
          <div className="card-meta"><span className="accent">{selected.category}</span><small>~{selected.distance} m away · {selected.radius} m radius</small></div>
          <h2><Link to={`/treasures/${selected.id}`}>{selected.title}</Link></h2><p>{selected.story}</p>
          <Link className="button button-primary detail-link" to={`/treasures/${selected.id}`}>Open treasure details</Link>
        </div>
        <div className="other-zones"><small>Other zones in view</small>
          {treasures.filter(t => t.id !== selected.id).map(t => <button className="zone-card" key={t.id} onClick={() => select(t)}>
            <img src={t.image} alt="" /><span><strong>{t.title}</strong><small>{t.category} · ~{t.distance} m · {t.radius} m radius</small></span>
          </button>)}
        </div>
      </motion.aside>}
      {!selected && <Button className="reopen" variant="secondary" onClick={() => select(treasures[0])}>Show selected zone</Button>}
    </div>}
  </div>
}
