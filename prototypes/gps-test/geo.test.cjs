const test = require('node:test');
const assert = require('node:assert/strict');
const geo = require('./geo.js');
test('distance handles zero, equator and antimeridian', () => {
  const a = { lat: 0, lon: 0 };
  assert.equal(geo.distance(a, a), 0);
  assert.ok(Math.abs(geo.distance(a, { lat: 0, lon: 1 }) - 111195.08) < 0.1);
  assert.ok(Math.abs(geo.distance({ lat: 0, lon: 179.9 }, { lat: 0, lon: -179.9 }) - 22239.02) < 0.1);
});
test('invalid coordinates are rejected', () => {
  assert.throws(() => geo.distance({ lat: 91, lon: 0 }, { lat: 0, lon: 0 }));
  assert.throws(() => geo.distance({ lat: NaN, lon: 0 }, { lat: 0, lon: 0 }));
});
test('relative projection preserves distance', () => {
  const a = { lat: 20, lon: 30 }, b = { lat: 20.001, lon: 30.001 };
  const p = geo.offset(a, b);
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - geo.distance(a, b)) < 1e-6);
  assert.ok(p.x > 0 && p.y > 0);
});
test('zone classification accounts for uncertainty and boundaries', () => {
  assert.equal(geo.classify(10, 5, 25), 'Inside');
  assert.equal(geo.classify(31, 5, 25), 'Outside');
  assert.equal(geo.classify(30, 5, 25), 'Uncertain');
  assert.equal(geo.classify(20, 5, 25), 'Inside');
  assert.equal(geo.classify(25, 0, 25), 'Inside');
  assert.throws(() => geo.classify(1, -1, 5));
});
test('median handles odd, even and empty samples', () => {
  assert.equal(geo.median([8, 1, 4]), 4);
  assert.equal(geo.median([8, 1, 4, 2]), 3);
  assert.equal(geo.median([]), null);
});
