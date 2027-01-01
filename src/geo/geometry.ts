import type { MultiPolygon, Polygon, Position } from 'geojson'

export type LngLat = [number, number]
export type Boundary = Polygon | MultiPolygon
const R = 6371008.8
const rad = (n: number) => n * Math.PI / 180
const deg = (n: number) => n * 180 / Math.PI

export function validPosition(p: unknown): p is LngLat {
  return Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
    Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90
}
export function distance(a: LngLat, b: LngLat): number {
  if (!validPosition(a) || !validPosition(b)) throw new RangeError('Invalid coordinates')
  const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))))
}
export function destination(p: LngLat, meters: number, bearing: number): LngLat {
  if (!validPosition(p) || !Number.isFinite(meters) || meters < 0 || !Number.isFinite(bearing)) throw new RangeError('Invalid destination')
  const lat = rad(p[1]), lon = rad(p[0]), b = rad(bearing), d = meters / R
  const y = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(b))
  const x = lon + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * Math.sin(y))
  return [((deg(x) + 540) % 360) - 180, deg(y)]
}
export function circle(center: LngLat, radius: number): Polygon {
  if (!Number.isFinite(radius) || radius <= 0) throw new RangeError('Invalid radius')
  const ring = Array.from({ length: 65 }, (_, i) => destination(center, radius, i * 360 / 64))
  ring[64] = ring[0]
  return { type: 'Polygon', coordinates: [ring] }
}
function onSegment(p: Position, a: Position, b: Position): boolean {
  const cross = (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])
  return Math.abs(cross) < 1e-12 && p[0] >= Math.min(a[0], b[0]) - 1e-10 &&
    p[0] <= Math.max(a[0], b[0]) + 1e-10 && p[1] >= Math.min(a[1], b[1]) - 1e-10 && p[1] <= Math.max(a[1], b[1]) + 1e-10
}
function inRing(p: LngLat, ring: Position[]): 'inside' | 'edge' | 'outside' {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i]
    if (onSegment(p, a, b)) return 'edge'
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside
  }
  return inside ? 'inside' : 'outside'
}
function cross(a: Position, b: Position, c: Position): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
}
function intersects(a: Position, b: Position, c: Position, d: Position): boolean {
  const abC = cross(a, b, c), abD = cross(a, b, d), cdA = cross(c, d, a), cdB = cross(c, d, b)
  return (abC * abD < 0 && cdA * cdB < 0) ||
    onSegment([c[0], c[1]], a, b) || onSegment([d[0], d[1]], a, b) ||
    onSegment([a[0], a[1]], c, d) || onSegment([b[0], b[1]], c, d)
}
// Reject malformed and self-crossing rings before accepting a configuration.
export function validBoundary(boundary: Boundary): boolean {
  if (!boundary || !['Polygon', 'MultiPolygon'].includes(boundary.type)) return false
  const polygons = boundary.type === 'Polygon' ? [boundary.coordinates] : boundary.coordinates
  if (!Array.isArray(polygons) || !polygons.length) return false
  return polygons.every(rings => {
    if (!Array.isArray(rings) || !rings.length) return false
    for (const ring of rings) {
      if (!Array.isArray(ring) || ring.length < 4 || ring.some(p => !validPosition(p)) ||
        ring[0][0] !== ring.at(-1)?.[0] || ring[0][1] !== ring.at(-1)?.[1]) return false
      let area = 0
      for (let i = 0; i < ring.length - 1; i++) {
        if (ring[i][0] === ring[i + 1][0] && ring[i][1] === ring[i + 1][1]) return false
        area += cross(ring[0], ring[i], ring[i + 1])
        for (let j = i + 2; j < ring.length - 1; j++) {
          if (i === 0 && j === ring.length - 2) continue
          if (intersects(ring[i], ring[i + 1], ring[j], ring[j + 1])) return false
        }
      }
      if (Math.abs(area) < 1e-14) return false
    }
    for (let i = 1; i < rings.length; i++) {
      if (inRing([rings[i][0][0], rings[i][0][1]], rings[0]) !== 'inside') return false
      for (let j = 0; j < i; j++) {
        for (let a = 0; a < rings[i].length - 1; a++)
          for (let b = 0; b < rings[j].length - 1; b++)
            if (intersects(rings[i][a], rings[i][a + 1], rings[j][b], rings[j][b + 1])) return false
        if (j > 0 && (inRing([rings[i][0][0], rings[i][0][1]], rings[j]) !== 'outside' ||
          inRing([rings[j][0][0], rings[j][0][1]], rings[i]) !== 'outside')) return false
      }
    }
    return true
  })
}
// WGS84 local campus polygons. Edges are included, hole interiors excluded.
export function covers(boundary: Boundary, p: LngLat): boolean {
  if (!validPosition(p)) return false
  const polygons = boundary.type === 'Polygon' ? [boundary.coordinates] : boundary.coordinates
  return polygons.some(rings => {
    if (!rings.length || rings.some(r => r.length < 4 || r.some(v => !validPosition(v)) ||
      r[0][0] !== r.at(-1)?.[0] || r[0][1] !== r.at(-1)?.[1])) return false
    const outer = inRing(p, rings[0])
    return outer !== 'outside' && !rings.slice(1).some(r => inRing(p, r) === 'inside')
  })
}
// Sampled preview only. Production must check full geometry in PostGIS.
export function zoneWithin(boundary: Boundary, center: LngLat, radius: number): boolean {
  return validPosition(center) && Number.isFinite(radius) && radius > 0 && covers(boundary, center) &&
    circle(center, radius).coordinates[0].every(p => covers(boundary, [p[0], p[1]]))
}
export function zoneDistance(position: LngLat, center: LngLat, radius: number, accuracy: number) {
  if (![radius, accuracy].every(Number.isFinite) || radius <= 0 || accuracy < 0) throw new RangeError('Invalid measurements')
  const centerDistance = distance(position, center)
  return { centerDistance, areaDistance: Math.max(0, centerDistance - radius),
    status: centerDistance + accuracy <= radius ? 'Inside' : centerDistance - accuracy > radius ? 'Outside' : 'Uncertain' } as const
}
