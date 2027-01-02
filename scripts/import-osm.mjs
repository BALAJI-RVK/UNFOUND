/* global fetch, console, URLSearchParams, process */
// Run without flags to rebuild from the reviewed snapshot. --refresh fetches OSM
// into memory and writes it only after validation. Review the resulting diff.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { convertElement, minimizeSnapshot } from './osm-geometry.mjs'

const bbox = '16.437,80.617,16.447,80.632'
const filters = ['building', '"building:part"', 'highway', 'landuse', 'leisure',
  'natural=water', 'waterway', 'amenity', 'tourism', 'historic', 'entrance']
export const query = `[out:json][timeout:90];(${filters.map(f => `nwr[${f}](${bbox});`).join('')});out geom;`
const snapshot = 'data/osm/klu-overpass.json'
let data
if (process.argv.includes('--refresh')) {
  const response = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST', body: new URLSearchParams({ data: query }),
    headers: { 'User-Agent': 'UNFOUND-campus-research/1.0' },
  })
  if (!response.ok) throw new Error(`Overpass returned ${response.status}`)
  data = await response.json()
} else data = JSON.parse(await readFile(snapshot, 'utf8'))
if (!Array.isArray(data.elements) || !data.osm3s?.timestamp_osm_base || data.remark)
  throw new Error('Incomplete Overpass response; no files written.')
data = minimizeSnapshot(data)
const features = data.elements.map(convertElement).filter(Boolean)
if (!features.some(f => f.properties.kind === 'building')) throw new Error('No buildings found.')
const counts = Object.fromEntries([...new Set(features.map(f => f.properties.kind))].sort()
  .map(kind => [kind, features.filter(f => f.properties.kind === kind).length]))
await mkdir('public/maps', { recursive: true })
if (process.argv.includes('--refresh')) await writeFile(snapshot, JSON.stringify(data, null, 2) + '\n')
await writeFile('public/maps/klu-osm.geojson', JSON.stringify({ type: 'FeatureCollection', features }))
await writeFile('public/maps/klu-osm-metadata.json', JSON.stringify({
  source: 'https://overpass-api.de/api/interpreter', query, bbox,
  snapshot: data.osm3s.timestamp_osm_base, license: 'ODbL-1.0',
  attribution: '© OpenStreetMap contributors', elements: data.elements.length, counts,
}, null, 2) + '\n')
console.log('Imported OSM features', counts)
