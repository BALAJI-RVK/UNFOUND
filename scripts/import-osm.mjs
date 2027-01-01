/* global fetch, console */
// Refresh deliberately, then review the diff and OSM attribution before committing.
import { mkdir, writeFile } from 'node:fs/promises'

const bbox = '16.437,80.617,16.447,80.632'
const query = `[out:json][timeout:90];(way[building](${bbox});way[highway](${bbox});way[landuse](${bbox});way[leisure](${bbox});way[natural=water](${bbox});way[waterway](${bbox});way[amenity=university](${bbox}););out geom;`
const response = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(query), {
  headers: { 'User-Agent': 'UNFOUND-map-research/0.1' },
})
if (!response.ok) throw new Error(`Overpass returned ${response.status}`)
const data = await response.json()
const features = []
let boundary
for (const way of data.elements) {
  if (way.type !== 'way' || !way.geometry?.length || way.geometry.some(p => !p)) continue
  const t = way.tags ?? {}, coordinates = way.geometry.map(p => [p.lon, p.lat])
  const closed = coordinates.length >= 4 && String(coordinates[0]) === String(coordinates.at(-1))
  let kind = ''
  if (way.id === 1249411756 && closed && t.amenity === 'university') {
    kind = 'campus'
    boundary = { type: 'Polygon', coordinates: [coordinates] }
  } else if (t.building && closed) kind = 'building'
  else if ((t.natural === 'water' || t.leisure === 'swimming_pool') && closed) kind = 'water'
  else if (closed && (/^(grass|meadow|forest|farmland|orchard|recreation_ground)$/.test(t.landuse ?? '') ||
    /^(park|garden|playground|pitch)$/.test(t.leisure ?? ''))) kind = 'green'
  else if ((t.landuse || t.leisure) && closed) kind = 'land'
  else if (t.highway) kind = /footway|path|pedestrian|steps/.test(t.highway) ? 'path' : 'road'
  else if (t.waterway) kind = 'waterway'
  if (!kind) continue
  const polygon = ['campus', 'building', 'water', 'green', 'land'].includes(kind)
  features.push({ type: 'Feature', id: way.id, properties: { kind },
    geometry: { type: polygon ? 'Polygon' : 'LineString', coordinates: polygon ? [coordinates] : coordinates } })
}
if (!boundary) throw new Error('Candidate university way missing or no longer closed; review manually.')
await mkdir('public/maps', { recursive: true })
await mkdir('src/geo', { recursive: true })
await writeFile('public/maps/klu-osm.geojson', JSON.stringify({ type: 'FeatureCollection', features }))
await writeFile('public/maps/klu-osm-metadata.json', JSON.stringify({ source: 'https://overpass-api.de/api/interpreter',
  query, snapshot: data.osm3s?.timestamp_osm_base, license: 'ODbL-1.0', attribution: '© OpenStreetMap contributors' }, null, 2) + '\n')
await writeFile('src/geo/campus-data.ts', `// OSM way 1249411756, provisional and unapproved. ODbL.\nimport type { Polygon } from 'geojson'\nexport const candidateBoundary: Polygon = ${JSON.stringify(boundary)}\n`)
console.log(`Imported ${features.length} features; OSM snapshot ${data.osm3s?.timestamp_osm_base}`)
