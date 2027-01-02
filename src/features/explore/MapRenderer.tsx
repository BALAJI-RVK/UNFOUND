import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { mapStyle, previewStyle } from '../../geo/map-styles'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { GeoJSONSource, Map as LibreMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed } from 'lucide-react'
import { Button } from '../../components/ui'
import { mapBounds, simulatedPosition } from '../../geo/campus'
import { ownerLabBounds, ownerLabTestPosition } from '../../geo/owner-lab'
import { circle, destination, zoneDistance, type LngLat } from '../../geo/geometry'
import { useGeolocation } from '../../geo/location'
import type { Treasure } from '../../demo/store'
import { useDemo } from '../../demo/context'

maplibregl.setWorkerUrl(workerUrl)

export type MapProps = {
  treasures: Treasure[]; selected: Treasure | null; onSelect: (t: Treasure) => void
  onPlace?: (center: LngLat) => void; placement?: { center: LngLat; radius: number; privatePoint?: LngLat; showZone?: boolean; provisional?: boolean; pinLabel?: string }
  focusPoint?: LngLat
}
type MapView = '2D' | '2.5D'
const preferenceKey = 'unfound.map-view'
function savedView(): MapView {
  try { return localStorage.getItem(preferenceKey) === '2.5D' ? '2.5D' : '2D' } catch { return '2D' }
}
function saveView(view: MapView) {
  try { localStorage.setItem(preferenceKey, view) } catch { /* Storage may be unavailable. */ }
}
function feature(center: LngLat, radius: number, selected = false, id = '') {
  return { type: 'Feature' as const, properties: { selected, id }, geometry: circle(center, radius) }
}
const mapPoint = (t: Treasure) => t.place.mode === 'indoor' ? t.place.buildingPosition : t.place.center
export function GeographicMap({ treasures, selected, onSelect, onPlace, placement, focusPoint }: MapProps) {
  const { mode: appMode, ownerLab, guest, proximityChecked } = useDemo()
  const [params] = useSearchParams()
  const style = previewStyle(params.get('mapStyle'), import.meta.env.DEV)
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<LibreMap | null>(null)
  const placeCallback = useRef(onPlace)
  const selection = useRef({ treasures, onSelect, selected })
  const markerGroups = useRef<{ button: HTMLButtonElement; ids: string[] }[]>([])
  const initialCenter = useRef(placement?.center ?? (selected && mapPoint(selected)) ?? (ownerLab ? [0, 0] : simulatedPosition))
  const initialPlacement = useRef(Boolean(placement))
  const selectedId = useRef(selected?.id)
  const [loaded, setLoaded] = useState(false), [failed, setFailed] = useState(false)
  const [view, setView] = useState<MapView>(savedView), [viewMessage, setViewMessage] = useState('')
  const [testPosition, setTestPosition] = useState<LngLat | null>(null)
  const viewRef = useRef(view)
  const ready = loaded
  const location = useGeolocation()
  const { mode } = location
  const fix = useMemo(() => ownerLab ? testPosition && { position: testPosition, accuracy: 12, timestamp: 0 } : location.fix,
    [ownerLab, testPosition, location.fix])
  useEffect(() => { placeCallback.current = onPlace }, [onPlace])
  useEffect(() => { selection.current = { treasures, onSelect, selected } }, [treasures, onSelect, selected])
  useEffect(() => {
    let cancelled = false
    let instance: LibreMap | undefined
    let observer: ResizeObserver | undefined
    queueMicrotask(() => { if (!cancelled) { setLoaded(false); setFailed(false) } })
    async function initialize() {
      await document.fonts?.load('12px Inter').catch(() => {})
      if (cancelled || !container.current) return
      try {
        instance = new maplibregl.Map({ container: container.current, style: mapStyle(style, ownerLab), center: initialCenter.current as LngLat, pitch: 0,
          zoom: initialPlacement.current ? (container.current.clientWidth < 600 ? 17 : 17.5) :
            (container.current.clientWidth < 600 ? 16.6 : 17.2),
          maxBounds: ownerLab ? ownerLabBounds : mapBounds,
          maxZoom: 20, minZoom: 13,
          attributionControl: { compact: false }, dragRotate: false, pitchWithRotate: false })
      } catch { setFailed(true); return }
      const current = instance
      map.current = current
      current.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
      current.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      current.on('load', () => { setLoaded(true); setFailed(false) })
      current.on('movestart', () => current.getContainer().removeAttribute('data-map-ready'))
      current.on('idle', () => current.getContainer().setAttribute('data-map-ready', 'true'))
      current.on('error', () => {
        if (viewRef.current === '2.5D' && current.getLayer('building-height')) {
          void import('../../geo/relief-layer').then(m => m.disableRelief(current, true)).catch(() => {})
          viewRef.current = '2D'; setView('2D'); saveView('2D')
          setViewMessage('Perspective unavailable. Showing 2D.')
        } else setFailed(true)
      })
      current.on('click', e => placeCallback.current?.([e.lngLat.lng, e.lngLat.lat]))
      current.on('click', 'zone-fill', e => {
        const id = e.features?.[0]?.properties?.id
        const treasure = selection.current.treasures.find(t => t.id === id)
        if (treasure) selection.current.onSelect(treasure)
      })
      observer = new ResizeObserver(() => current.resize())
      observer.observe(container.current)
    }
    void initialize()
    return () => { cancelled = true; observer?.disconnect(); instance?.remove(); map.current = null }
  }, [style, ownerLab])
  useEffect(() => {
    if (!ready || !map.current) return
    const current = map.current
    let cancelled = false
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (view === '2.5D') {
      void import('../../geo/relief-layer').then(m => {
        if (!cancelled) m.enableRelief(current, reduced)
      }).catch(() => {
        if (cancelled) return
        viewRef.current = '2D'; setView('2D'); saveView('2D')
        setViewMessage('Perspective unavailable. Showing 2D.')
        if (current.getLayer('building-height')) current.removeLayer('building-height')
        current.easeTo({ pitch: 0, duration: 0 })
      })
    } else if (current.getLayer('building-height')) {
      current.removeLayer('building-height'); current.easeTo({ pitch: 0, duration: reduced ? 0 : 300 })
    }
    return () => { cancelled = true }
  }, [ready, view])
  useEffect(() => {
    if (!ready || !map.current || selectedId.current === selected?.id) return
    selectedId.current = selected?.id
    const point = selected && mapPoint(selected)
    if (point) map.current.easeTo({ center: point,
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 })
  }, [ready, selected])
  useEffect(() => {
    if (ready && focusPoint) map.current?.easeTo({ center: focusPoint, duration: 0 })
  }, [ready, focusPoint])
  useEffect(() => {
    if (!ready || !map.current) return
    const zones = placement ? placement.showZone === false ? [] : [{ ...feature(placement.center, placement.radius, true),
      properties: { selected: true, id: '', provisional: !!placement.provisional } }] :
      treasures.filter(t => t.place.mode === 'outdoor').map(t => feature(t.place.center, t.place.radius, t.id === selected?.id, t.id))
    ;(map.current.getSource('zones') as GeoJSONSource).setData({ type: 'FeatureCollection', features: zones })
    const active = placement ? placement.showZone === false ? null : placement : (selected?.place.mode === 'outdoor' ? selected.place : null)
    ;(map.current.getSource('halo') as GeoJSONSource).setData({ type: 'FeatureCollection',
      features: active ? [feature(active.center, active.radius * 1.2)] : [] })
  }, [ready, treasures, selected, placement])
  useEffect(() => {
    if (!ready || !map.current) return
    const features = fix ? [feature(fix.position, Math.max(1, fix.accuracy))] : []
    ;(map.current.getSource('accuracy') as GeoJSONSource).setData({ type: 'FeatureCollection', features })
  }, [ready, fix])
  useEffect(() => {
    if (!ready || !map.current) return
    const current = map.current
    let markers: Marker[] = []
    function renderMarkers() {
      markers.forEach(m => m.remove()); markers = []; markerGroups.current = []
      const groups: { point: { x: number; y: number }; items: Treasure[] }[] = []
      for (const t of treasures) {
        const position = mapPoint(t)
        if (!position) continue
        const point = current.project(position)
        const group = groups.find(g => g.items[0].place.mode === t.place.mode && Math.hypot(g.point.x - point.x, g.point.y - point.y) < 36)
        if (group) group.items.push(t)
        else groups.push({ point, items: [t] })
      }
      for (const { items } of groups) {
      const t = items[0]
      const button = document.createElement('button')
      const ids = items.map(x => x.id)
      const indoor = t.place.mode === 'indoor'
      button.className = 'geo-marker' + (indoor ? ' indoor-marker' : '') + (ids.includes(selection.current.selected?.id ?? '') ? ' selected' : '')
      button.setAttribute('aria-label', items.length > 1 ? `Select next of ${items.length} ${indoor ? 'indoor treasures' : 'overlapping search zones'}` : `Select ${t.title} ${indoor ? 'building' : 'search zone'}`)
      if (indoor) { const icon = document.createElement('span'); icon.textContent = '▦'; icon.setAttribute('aria-hidden', 'true'); button.append(icon) }
      else { const image = document.createElement('img'); image.src = t.image; image.alt = ''; image.decoding = 'async'; button.append(image) }
      if (items.length > 1) { const count = document.createElement('span'); count.className = 'marker-count'; count.textContent = String(items.length); button.append(count) }
      button.addEventListener('click', e => {
        e.stopPropagation()
        const i = ids.indexOf(selection.current.selected?.id ?? '')
        selection.current.onSelect(items[(i + 1) % items.length])
      })
      markerGroups.current.push({ button, ids })
      markers.push(new maplibregl.Marker({ element: button, offset: [0, -18] }).setLngLat(mapPoint(t)!).addTo(current))
      }
    }
    renderMarkers(); current.on('moveend', renderMarkers)
    return () => { current.off('moveend', renderMarkers); markers.forEach(m => m.remove()); markerGroups.current = [] }
  }, [ready, treasures])
  useEffect(() => {
    for (const group of markerGroups.current) group.button.classList.toggle('selected', group.ids.includes(selected?.id ?? ''))
  }, [selected])
  useEffect(() => {
    if (!ready || !map.current || !fix) return
    const element = document.createElement('span')
    element.className = 'geo-position'; element.setAttribute('aria-label', `${ownerLab ? 'Simulated test' : mode} location, accuracy ${Math.round(fix.accuracy)} meters`)
    const marker = new maplibregl.Marker({ element }).setLngLat(fix.position).addTo(map.current)
    return () => { marker.remove() }
  }, [ready, fix, mode, ownerLab])
  useEffect(() => {
    if (!ready || !map.current || !placement?.privatePoint) return
    const element = document.createElement('button')
    element.type = 'button'
    element.className = 'geo-position private-position'
    element.setAttribute('aria-label', placement.pinLabel ?? 'Move hiding pin with arrow keys')
    const marker = new maplibregl.Marker({ element, draggable: true }).setLngLat(placement.privatePoint).addTo(map.current)
    const update = () => { const p = marker.getLngLat(); placeCallback.current?.([p.lng, p.lat]) }
    marker.on('dragend', update)
    element.addEventListener('click', e => e.stopPropagation())
    element.addEventListener('keydown', e => {
      const bearing = ({ ArrowUp: 0, ArrowRight: 90, ArrowDown: 180, ArrowLeft: 270 } as Record<string, number>)[e.key]
      if (bearing === undefined) return
      e.preventDefault(); const p = marker.getLngLat(); marker.setLngLat(destination([p.lng, p.lat], 1, bearing)); update()
    })
    return () => { marker.remove() }
  }, [ready, placement?.privatePoint, placement?.pinLabel])
  const radius = placement?.radius ?? selected?.place.radius ?? 30
  const warning = fix && fix.accuracy > radius
  const proximity = fix && selected?.place.mode === 'outdoor' ? zoneDistance(fix.position, selected.place.center, radius, fix.accuracy) : null
  const mapMessage = guest && !proximityChecked ? '' : location.message
  return <div className="map-canvas geographic-map">
    <div className="libre-canvas" ref={container} aria-label="Geographical map" />
    {failed && <div className="geo-failure" role="alert">Map rendering is unavailable on this device. Use the list or try a WebGL-enabled browser.</div>}
    {!placement && <div className="map-view-control" role="group" aria-label="Map view">
      {(['2D', '2.5D'] as const).map(v => <button key={v} aria-pressed={view === v} onClick={() => {
        viewRef.current = v; setView(v); saveView(v); setViewMessage('')
      }}>{v}</button>)}
    </div>}
    {viewMessage && <div className="map-view-message" role="status">{viewMessage}</div>}
    <div className="geo-map-label"><span>{ownerLab ? 'Synthetic test map' : appMode === 'demo' ? 'Provisional campus map' : 'Local map coverage'}</span><small>{ownerLab ? testPosition ? 'Simulated test location' : 'Device location off' : mode === 'simulated' ? 'Simulated location' : mode === 'device' ? 'Device location' : 'Location off'}{fix ? ` · ±${Math.round(fix.accuracy)} m` : ''}</small></div>
    {ownerLab && <button className="test-locate" type="button" onClick={() => {
      setTestPosition([...ownerLabTestPosition]); map.current?.easeTo({ center: ownerLabTestPosition, duration: 0 }); onPlace?.([...ownerLabTestPosition])
    }}><LocateFixed size={16} /> Use Test Location</button>}
    {!ownerLab && !placement && <Button variant="secondary" className="geo-locate" aria-label={fix ? 'Center on my location' : 'Enable location'}
      title={fix ? 'Center on my location' : 'Enable location'} onClick={() => {
        if (fix) map.current?.easeTo({ center: fix.position, duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400 })
        else if (appMode === 'demo') location.simulate()
        else if (!location.enabled) location.setEnabled(true)
        else location.startDevice()
      }}><LocateFixed size={19} /></Button>}
    {!ownerLab && (mapMessage || warning || proximity) && <div className="geo-status" role="status">
      {mapMessage || (warning ? 'Location uncertainty exceeds the search radius.' :
        proximity ? `${Math.round(proximity.areaDistance)} m to zone · ${Math.round(proximity.centerDistance)} m to center · ${proximity.status}` : '')}
    </div>}
  </div>
}
