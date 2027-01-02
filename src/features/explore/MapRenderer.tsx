import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { mapStyle, previewStyle, type MapStyle } from '../../geo/map-styles'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { GeoJSONSource, Map as LibreMap, Marker } from 'maplibre-gl'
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
function feature(center: LngLat, radius: number, selected = false, id = '') {
  return { type: 'Feature' as const, properties: { selected, id }, geometry: circle(center, radius) }
}
export function GeographicMap({ treasures, selected, onSelect, onPlace, placement }: MapProps) {
  const { mode: appMode } = useDemo()
  const [params] = useSearchParams()
  const preview = previewStyle(params.get('mapStyle'), import.meta.env.DEV)
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<LibreMap | null>(null)
  const placeCallback = useRef(onPlace)
  const selection = useRef({ treasures, onSelect })
  const initialCenter = useRef(placement?.center ?? selected?.place.center ?? simulatedPosition)
  const initialPlacement = useRef(Boolean(placement))
  const selectedId = useRef(selected?.id)
  const [loadedStyle, setLoadedStyle] = useState<MapStyle | null>(null), [failedStyle, setFailedStyle] = useState<MapStyle | null>(null)
  const [controls, setControls] = useState(false)
  const ready = loadedStyle === preview, failed = failedStyle === preview
  const location = useGeolocation()
  const { fix, mode } = location
  useEffect(() => { placeCallback.current = onPlace }, [onPlace])
  useEffect(() => { selection.current = { treasures, onSelect } }, [treasures, onSelect])
  useEffect(() => {
    let cancelled = false
    let instance: LibreMap | undefined
    let observer: ResizeObserver | undefined
    queueMicrotask(() => { if (!cancelled) setLoadedStyle(null) })
    async function initialize() {
      await document.fonts?.load('12px Inter').catch(() => {})
      if (cancelled || !container.current) return
      try {
        instance = new maplibregl.Map({ container: container.current, style: mapStyle(preview), center: initialCenter.current, pitch: preview === 'relief' ? 35 : 0,
          zoom: initialPlacement.current ? (container.current.clientWidth < 600 ? 17 : 17.5) :
            (container.current.clientWidth < 600 ? 16.3 : 17),
          maxBounds: mapBounds,
          maxZoom: 20, minZoom: 13,
          attributionControl: { compact: false }, dragRotate: false, pitchWithRotate: false })
      } catch { setFailedStyle(preview); return }
      const current = instance
      map.current = current
      current.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
      current.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      current.on('load', () => { setLoadedStyle(preview); setFailedStyle(null) })
      current.on('movestart', () => current.getContainer().removeAttribute('data-map-ready'))
      current.on('idle', () => current.getContainer().setAttribute('data-map-ready', 'true'))
      current.on('error', () => setFailedStyle(preview))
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
  }, [preview])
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
    {appMode === 'live' && !fix ? <Button variant="secondary" className="geo-enable" onClick={location.startDevice}>
      <LocateFixed size={19} /> Enable location</Button> :
      <Button variant="secondary" className="geo-locate" aria-label="Location options" aria-expanded={controls} onClick={() => setControls(!controls)}><LocateFixed size={19} /></Button>}
    {controls && <div className="geo-controls">
      <strong>Location options</strong>
      <small>Red outlines show search zones. Blue shows device-reported uncertainty.</small>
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
