import test from 'node:test'
import assert from 'node:assert/strict'
import { mapStyle, previewStyle, previewStyles } from '../src/geo/map-styles.ts'

test('preview styles are development-only and default to flat 2D', () => {
  for (const style of previewStyles) {
    assert.equal(previewStyle(style, true), style)
    assert.equal(previewStyle(style, false), 'standard')
  }
  assert.equal(previewStyle('unknown', true), 'standard')
  assert.ok(!mapStyle('standard').layers.some(l => l.type === 'fill-extrusion'))
})

test('styles use local sources and keep search and accuracy separate', () => {
  for (const style of ['standard', ...previewStyles]) {
    const spec = mapStyle(style)
    assert.equal(spec.glyphs, undefined)
    assert.equal(spec.sources.osm.data, '/maps/klu-osm.geojson')
    assert.ok(spec.layers.some(l => l.id === 'place-labels'))
    assert.ok(spec.layers.some(l => l.id === 'zone-line'))
    assert.ok(spec.layers.some(l => l.id === 'accuracy-line'))
  }
  const extrusion = mapStyle('relief').layers.find(l => l.type === 'fill-extrusion')
  assert.ok(extrusion)
  assert.ok(JSON.stringify(extrusion.filter).includes('height_m'))
})
