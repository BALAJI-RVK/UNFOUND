/* global console */
import { readFile } from 'node:fs/promises'
import { closed } from './osm-geometry.mjs'
const data = JSON.parse(await readFile('public/maps/klu-verified-overlay.geojson', 'utf8'))
if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error('Expected FeatureCollection')
for (const f of data.features) {
  const p = f.properties ?? {}, g = f.geometry ?? {}
  if (f.type !== 'Feature' || p.verification_status !== 'verified' || !/^https:\/\//.test(p.source_url ?? '') ||
      !p.license || !/^\d{4}-\d{2}-\d{2}$/.test(p.verified_at ?? '') ||
      !['building','path','green','sports','landmark','entrance'].includes(p.kind))
    throw new Error('Overlay feature requires a verified source, date, license and kind')
  const valid = c => Array.isArray(c) && c.length === 2 && Number.isFinite(c[0]) && Number.isFinite(c[1]) &&
    c[0] >= -180 && c[0] <= 180 && c[1] >= -90 && c[1] <= 90
  const rings = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []
  if (g.type === 'Point' ? !valid(g.coordinates) : g.type === 'LineString' ?
    g.coordinates.length < 2 || !g.coordinates.every(valid) : !rings.length || !rings.every(r => closed(r) && r.every(valid)))
    throw new Error('Invalid overlay geometry')
}
console.log(`Verified overlay: ${data.features.length} features`)
