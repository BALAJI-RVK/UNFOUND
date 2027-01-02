import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { stitchRings, relationGeometry, convertElement, classify, minimizeSnapshot } from '../scripts/osm-geometry.mjs'

test('snapshot retains importer tags and drops contact metadata', () => {
  const data = minimizeSnapshot({ osm3s: { timestamp_osm_base: 'test' }, elements: [
    { type: 'node', id: 1, lat: 1, lon: 1, user: 'contributor', tags: { name: 'Test', phone: 'private', email: 'private' } },
  ] })
  assert.deepEqual(data.elements[0].tags, { name: 'Test' })
  assert.equal(data.elements[0].user, undefined)
})

test('multipolygon joins reversed ways and preserves holes', () => {
  const geometry = coords => coords.map(([lon, lat]) => ({ lon, lat }))
  const relation = { tags: { type: 'multipolygon', building: 'yes' }, members: [
    { type: 'way', role: 'outer', geometry: geometry([[0,0],[4,0],[4,4]]) },
    { type: 'way', role: 'outer', geometry: geometry([[0,0],[0,4],[4,4]]) },
    { type: 'way', role: 'inner', geometry: geometry([[1,1],[2,1],[2,2],[1,1]]) },
  ] }
  const result = relationGeometry(relation)
  assert.equal(result.type, 'Polygon')
  assert.equal(result.coordinates.length, 2)
  assert.equal(stitchRings([[[0,0],[1,0]]]), null)
  assert.equal(relationGeometry({ ...relation, tags: { type: 'waterway' } }), null)
})
test('classifies public features and marks level-based height estimates', () => {
  const feature = convertElement({ type: 'way', id: 1, tags: { building: 'yes', 'building:levels': '3', name: 'Test' },
    geometry: [[0,0],[1,0],[1,1],[0,0]].map(([lon,lat]) => ({lon,lat})) })
  assert.equal(feature.properties.height_m, 9)
  assert.equal(feature.properties.height_source, 'levels_estimate')
  assert.equal(classify({ access: 'private', entrance: 'main' }, { type: 'Point' }, 'node'), null)
  assert.equal(classify({ highway: 'footway' }, { type: 'LineString' }, 'way'), 'path')
})
test('reviewed OSM extract has unique IDs and preserves provenance', async () => {
  const data = JSON.parse(await readFile('public/maps/klu-osm.geojson', 'utf8'))
  const metadata = JSON.parse(await readFile('public/maps/klu-osm-metadata.json', 'utf8'))
  assert.equal(new Set(data.features.map(f => f.id)).size, data.features.length)
  assert.equal(metadata.license, 'ODbL-1.0')
  assert.ok(data.features.some(f => f.properties.kind === 'building' && f.properties.osm_type === 'relation'))
  assert.ok(data.features.every(f => f.properties.osm_id && f.properties.osm_type))
})
