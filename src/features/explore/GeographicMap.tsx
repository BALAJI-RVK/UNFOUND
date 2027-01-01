import { lazy, Suspense } from 'react'
import type { MapProps } from './MapRenderer'

const MapRenderer = lazy(() => import('./MapRenderer').then(module => ({ default: module.GeographicMap })))
export function GeographicMap(props: MapProps) {
  return <Suspense fallback={<div className="map-canvas" role="status">Loading geographic map…</div>}><MapRenderer {...props} /></Suspense>
}
