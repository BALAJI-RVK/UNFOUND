import test from 'node:test'
import assert from 'node:assert/strict'
import { circle, covers, destination, distance, validBoundary, validPosition, zoneDistance, zoneWithin } from '../src/geo/geometry.ts'
import { candidateBoundary } from '../src/geo/campus-data.ts'
import { campus, demoCenters, simulatedPosition } from '../src/geo/campus.ts'

const square = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] }
test('meter distances and circles are independent of map zoom', () => {
  const start = [80.624, 16.442], end = destination(start, 30, 90)
  assert.ok(Math.abs(distance(start, end) - 30) < .001)
  assert.ok(Math.abs(distance([179.999, 0], [-179.999, 0]) - 222.39) < .1)
  assert.equal(circle(start, 30).coordinates[0].length, 65)
  assert.throws(() => distance([181, 0], start), RangeError)
  assert.equal(validPosition([16, 181]), false)
})
test('boundary validation covers edges, holes, invalid rings and multipolygons', () => {
  assert.ok(validBoundary(square))
  assert.ok(covers(square, [0, .5]))
  assert.equal(covers(square, [2, 2]), false)
  const hole = { type: 'Polygon', coordinates: [...square.coordinates, [[.2, .2], [.4, .2], [.4, .4], [.2, .4], [.2, .2]]] }
  assert.ok(validBoundary(hole))
  assert.equal(covers(hole, [.3, .3]), false)
  assert.ok(covers(hole, [.2, .3]))
  assert.ok(covers({ type: 'MultiPolygon', coordinates: [square.coordinates] }, [.5, .5]))
  assert.equal(validBoundary({ type: 'Polygon', coordinates: [[[0, 0], [1, 1], [0, 1], [1, 0], [0, 0]]] }), false)
  assert.equal(validBoundary({ type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1]]] }), false)
})
test('provisional campus contains demo zones and rejects outside positions', () => {
  assert.ok(validBoundary(candidateBoundary))
  assert.equal(campus.status, 'provisional')
  for (const p of [...demoCenters, simulatedPosition]) assert.ok(zoneWithin(campus.boundary, p, 50))
  assert.equal(covers(campus.boundary, [0, 0]), false)
  assert.equal(zoneWithin(campus.boundary, candidateBoundary.coordinates[0][0], 30), false)
})
test('zone distance and uncertainty distinguish center from area', () => {
  const center = [80.624, 16.442], p = destination(center, 50, 0)
  const result = zoneDistance(p, center, 30, 25)
  assert.ok(Math.abs(result.centerDistance - 50) < .001)
  assert.ok(Math.abs(result.areaDistance - 20) < .001)
  assert.equal(result.status, 'Uncertain')
  assert.equal(zoneDistance(center, center, 30, 10).status, 'Inside')
  assert.equal(zoneDistance(p, center, 30, 5).status, 'Outside')
  assert.throws(() => zoneDistance(center, center, 30, -1), RangeError)
})
