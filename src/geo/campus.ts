import { candidateBoundary } from './campus-data.ts'
import { destination, validBoundary, zoneWithin, type Boundary, type LngLat } from './geometry.ts'

export type CampusConfig = { name: string; boundary: Boundary; status: 'provisional' | 'approved' }
export const campus: CampusConfig = {
  name: 'KL University · Vaddeswaram',
  boundary: candidateBoundary,
  status: 'provisional',
}
if (!validBoundary(campus.boundary)) throw new Error('Invalid configured campus boundary')
// Coverage of the local OSM query, in longitude and latitude order.
export const mapBounds: [[number, number], [number, number]] = [[80.617, 16.437], [80.632, 16.447]]
const ring = (campus.boundary.type === 'Polygon' ? campus.boundary.coordinates : campus.boundary.coordinates.flat()).flat()
export const campusBounds: [[number, number], [number, number]] = [
  [Math.min(...ring.map(p => p[0])), Math.min(...ring.map(p => p[1]))],
  [Math.max(...ring.map(p => p[0])), Math.max(...ring.map(p => p[1]))],
]
// Fictional search zones sampled within the provisional OSM polygon. These are
// public area centers, with no private hiding points or claims about landmarks.
function demoCenter(x: number, y: number): LngLat {
  const [sw, ne] = campusBounds
  const target: LngLat = [sw[0] + (ne[0] - sw[0]) * x, sw[1] + (ne[1] - sw[1]) * y]
  if (zoneWithin(campus.boundary, target, 60)) return target
  for (let step = 1; step <= 40; step++) {
    for (let angle = 0; angle < 16; angle++) {
      const p: LngLat = [target[0] + (ne[0] - sw[0]) * step / 100 * Math.cos(angle * Math.PI / 8),
        target[1] + (ne[1] - sw[1]) * step / 100 * Math.sin(angle * Math.PI / 8)]
      if (zoneWithin(campus.boundary, p, 60)) return p
    }
  }
  throw new Error('No suitable demo area in configured campus')
}
const primary = demoCenter(.55, .55)
function nearby(meters: number, bearing: number): LngLat {
  for (const turn of [0, 15, -15, 30, -30, 60, -60, 90, -90, 180]) {
    const point = destination(primary, meters, bearing + turn)
    if (zoneWithin(campus.boundary, point, 55)) return point
  }
  throw new Error('Configured campus cannot fit the demo search areas')
}
export const demoCenters = [primary, nearby(135, 270), nearby(155, 160), nearby(170, 80), nearby(115, 320)]
export const simulatedPosition = nearby(70, 220)
