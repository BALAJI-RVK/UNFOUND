import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { GeoJSONSource, Map as LibreMap, Marker, StyleSpecification } from 'maplibre-gl'
import type { FeatureCollection, Polygon } from 'geojson'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed } from 'lucide-react'
import { Button } from '../../components/ui'
import { mapBounds, simulatedPosition } from '../../geo/campus'
import { circle, zoneDistance, type LngLat } from '../../geo/geometry'
import { useGeolocation } from '../../geo/location'
import type { Treasure } from '../../demo/store'
import { useDemo } from '../../demo/context'

maplibregl.setWorkerUrl(workerUrl)

export type MapProps = {
  treasures: Treasure[]; selected: Treasure | null; onSelect: (t: Treasure) => void
  onPlace?: (center: LngLat) => void; placement?: { center: LngLat; radius: number; privatePoint?: LngLat }
}
const empty = (): FeatureCollection<Polygon> => ({ type: 'FeatureCollection', features: [] })
const style: StyleSpecification = {
  version: 8,
  sources: {
    osm: { type: 'geojson', data: '/maps/klu-osm.geojson', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' },
    zones: { type: 'geojson', data: empty() },
    halo: { type: 'geojson', data: empty() },
    accuracy: { type: 'geojson', data: empty() },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#efefe9' } },
    { id: 'green', type: 'fill', source: 'osm', filter: ['==', ['get', 'kind'], 'green'], paint: { 'fill-color': '#dde6d5' } },
    { id: 'water', type: 'fill', source: 'osm', filter: ['==', ['get', 'kind'], 'water'], paint: { 'fill-color': '#d5e3ee' } },
    { id: 'waterway', type: 'line', source: 'osm', filter: ['==', ['get', 'kind'], 'waterway'], paint: { 'line-color': '#b8d5e8', 'line-width': 4 } },
    { id: 'buildings', type: 'fill', source: 'osm', filter: ['==', ['get', 'kind'], 'building'], paint: { 'fill-color': '#e3e3dc', 'fill-outline-color': '#c8c9c1' } },
    { id: 'roads-edge', type: 'line', source: 'osm', filter: ['==', ['get', 'kind'], 'road'], paint: { 'line-color': '#cbccc4', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 18, 14] } },
    { id: 'roads', type: 'line', source: 'osm', filter: ['==', ['get', 'kind'], 'road'], paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 18, 11] } },
    { id: 'paths', type: 'line', source: 'osm', filter: ['==', ['get', 'kind'], 'path'], paint: { 'line-color': '#ffffff', 'line-width': 3 } },
    { id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': '#bd4029', 'fill-opacity': .13 } },
    { id: 'zone-line', type: 'line', source: 'zones', paint: { 'line-color': '#bd4029', 'line-width': ['case', ['get', 'selected'], 2.5, 1.5] } },
    { id: 'zone-halo', type: 'line', source: 'halo', paint: { 'line-color': '#bd4029', 'line-width': 1, 'line-opacity': .6, 'line-dasharray': [3, 3] } },
    { id: 'accuracy-fill', type: 'fill', source: 'accuracy', paint: { 'fill-color': '#286be0', 'fill-opacity': .15 } },
    { id: 'accuracy-line', type: 'line', source: 'accuracy', paint: { 'line-color': '#286be0', 'line-width': 1 } },
  ],
}
function feature(center: LngLat, radius: number, selected = false, id = '') {
  return { type: 'Feature' as const, properties: { selected, id }, geometry: circle(center, radius) }
}
export function GeographicMap({ treasures, selected, onSelect, onPlace, placement }: MapProps) {
  const { mode: appMode } = useDemo()
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<LibreMap | null>(null)
  const placeCallback = useRef(onPlace)
  const selection = useRef({ treasures, onSelect })
  const initialCenter = useRef(placement?.center ?? selected?.place.center ?? simulatedPosition)
  const initialPlacement = useRef(Boolean(placement))
  const selectedId = useRef(selected?.id)
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [controls, setControls] = useState(false)
  const location = useGeolocation()
  const { fix, mode } = location
  useEffect(() => { placeCallback.current = onPlace }, [onPlace])
  useEffect(() => { selection.current = { treasures, onSelect } }, [treasures, onSelect])
  useEffect(() => {
    if (!container.current) return
    let instance: LibreMap
    try {
      instance = new maplibregl.Map({ container: container.current, style, center: initialCenter.current,
        zoom: initialPlacement.current ? (container.current.clientWidth < 600 ? 17 : 17.5) :
          (container.current.clientWidth < 600 ? 16.3 : 17),
        maxBounds: mapBounds,
        maxZoom: 20, minZoom: 13,
        attributionControl: { compact: false }, dragRotate: false, pitchWithRotate: false })
    } catch { queueMicrotask(() => setFailed(true)); return }
    map.current = instance
    instance.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
    instance.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    instance.on('load', () => setReady(true))
    instance.on('movestart', () => instance.getContainer().removeAttribute('data-map-ready'))
    instance.on('idle', () => instance.getContainer().setAttribute('data-map-ready', 'true'))
    instance.on('error', () => setFailed(true))
    instance.on('click', e => placeCallback.current?.([e.lngLat.lng, e.lngLat.lat]))
    instance.on('click', 'zone-fill', e => {
      const id = e.features?.[0]?.properties?.id
      const treasure = selection.current.treasures.find(t => t.id === id)
      if (treasure) selection.current.onSelect(treasure)
    })
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(container.current)
    return () => { observer.disconnect(); instance.remove(); map.current = null }
  }, [])
  useEffect(() => {
    if (!ready || !map.current || selectedId.current === selected?.id) return
    selectedId.current = selected?.id
    if (selected?.place.mode === 'outdoor') map.current.easeTo({ center: selected.place.center,
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 })
  }, [ready, selected])
  useEffect(() => {
    if (!ready || !map.current) return
    const zones = placement ? [feature(placement.center, placement.radius, true)] :
      treasures.filter(t => t.place.mode === 'outdoor').map(t => feature(t.place.center, t.place.radius, t.id === selected?.id, t.id))
    ;(map.current.getSource('zones') as GeoJSONSource).setData({ type: 'FeatureCollection', features: zones })
    const active = placement ?? (selected?.place.mode === 'outdoor' ? selected.place : null)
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
    const markers: Marker[] = []
    for (const t of treasures.filter(t => t.place.mode === 'outdoor')) {
      const button = document.createElement('button')
      button.className = 'geo-marker' + (t.id === selected?.id ? ' selected' : '')
      button.setAttribute('aria-label', `Select ${t.title} search zone`)
      const image = document.createElement('img')
      image.src = t.image; image.alt = ''; button.append(image)
      button.addEventListener('click', e => { e.stopPropagation(); onSelect(t) })
      markers.push(new maplibregl.Marker({ element: button, offset: [0, -18] }).setLngLat(t.place.center).addTo(map.current))
    }
    return () => markers.forEach(m => m.remove())
  }, [ready, treasures, selected, onSelect])
  useEffect(() => {
    if (!ready || !map.current || !fix) return
    const element = document.createElement('span')
    element.className = 'geo-position'; element.setAttribute('aria-label', `${mode} location, accuracy ${Math.round(fix.accuracy)} meters`)
    const marker = new maplibregl.Marker({ element }).setLngLat(fix.position).addTo(map.current)
    return () => { marker.remove() }
  }, [ready, fix, mode])
  useEffect(() => {
    if (!ready || !map.current || !placement?.privatePoint) return
    const element = document.createElement('span')
    element.className = 'geo-position private-position'
    element.setAttribute('aria-label', 'Private hiding point')
    const marker = new maplibregl.Marker({ element }).setLngLat(placement.privatePoint).addTo(map.current)
    return () => { marker.remove() }
  }, [ready, placement?.privatePoint])
  const radius = placement?.radius ?? selected?.place.radius ?? 30
  const warning = fix && fix.accuracy > radius
  const proximity = fix && selected?.place.mode === 'outdoor' ? zoneDistance(fix.position, selected.place.center, radius, fix.accuracy) : null
  return <div className="map-canvas geographic-map">
    <div className="libre-canvas" ref={container} aria-label="Geographical map" />
    {failed && <div className="geo-failure" role="alert">Map rendering is unavailable on this device. Use the list or try a WebGL-enabled browser.</div>}
    <div className="geo-map-label"><span>{appMode === 'demo' ? 'Provisional campus map' : 'Local map coverage'}</span><small>{mode === 'simulated' ? 'Simulated location' : mode === 'device' ? 'Device location' : 'Location off'}{fix ? ` · ±${Math.round(fix.accuracy)} m` : ''}</small></div>
    <Button variant="secondary" className="geo-locate" aria-label="Location options" aria-expanded={controls} onClick={() => setControls(!controls)}><LocateFixed size={19} /></Button>
    {controls && <div className="geo-controls">
      <strong>Location options</strong>
      <Button variant="secondary" onClick={location.startDevice}>Use device location</Button>
      {appMode === 'demo' && <Button variant="secondary" onClick={location.simulate}>Simulated location</Button>}
      <Button variant="ghost" onClick={location.stop}>Stop location</Button>
      <Button variant="ghost" onClick={() => { if (fix) map.current?.easeTo({ center: fix.position, duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 400 }); setControls(false) }}>Center on location</Button>
      <Button variant="ghost" onClick={() => setControls(false)}>Close</Button>
    </div>}
    {(location.message || warning || proximity) && <div className="geo-status" role="status">
      {location.message || (warning ? 'Location uncertainty exceeds the search radius.' :
        proximity ? `${Math.round(proximity.areaDistance)} m to zone · ${Math.round(proximity.centerDistance)} m to center · ${proximity.status}` : '')}
    </div>}
  </div>
}
