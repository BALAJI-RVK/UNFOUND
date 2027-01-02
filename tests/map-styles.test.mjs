import test from 'node:test'
import assert from 'node:assert/strict'
import { mapStyle, previewStyle } from '../src/geo/map-styles.ts'
import { enableRelief, disableRelief } from '../src/geo/relief-layer.ts'

test('editorial is the production default and architectural remains development-only', () => {
  assert.equal(previewStyle(null, false), 'editorial')
  assert.equal(previewStyle('architectural', false), 'editorial')
  assert.equal(previewStyle('architectural', true), 'architectural')
  const style = mapStyle('editorial')
  assert.equal(style.glyphs, undefined)
  assert.equal(style.sources.osm.data, '/maps/klu-osm.geojson')
  assert.ok(style.layers.some(l => l.id === 'place-labels'))
  assert.ok(!style.layers.some(l => l.type === 'fill-extrusion'))
})
test('optional relief uses only source heights and preserves camera center and zoom', () => {
  const layers = new Map(), camera = []
  const map = { getLayer: id => layers.get(id), addLayer: layer => layers.set(layer.id, layer),
    removeLayer: id => layers.delete(id), easeTo: options => camera.push(options) }
  enableRelief(map, true)
  const layer = layers.get('building-height')
  assert.ok(JSON.stringify(layer.filter).includes('height_m'))
  assert.deepEqual(camera[0], { pitch: 35, duration: 0 })
  disableRelief(map, true)
  assert.equal(layers.size, 0)
  assert.deepEqual(camera[1], { pitch: 0, duration: 0 })
})
