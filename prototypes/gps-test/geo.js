// Shared by the browser and the dependency-free Node tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LabGeo = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const R = 6371008.8;
  const rad = n => n * Math.PI / 180;
  function validate(p) {
    if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) ||
        Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) throw new RangeError('Invalid coordinates');
  }
  function distance(a, b) {
    validate(a); validate(b);
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
  }
  // Azimuthal equidistant projection centered on the reference.
  function offset(a, b) {
    const d = distance(a, b);
    const p = rad(a.lat), q = rad(b.lat), l = rad(b.lon - a.lon);
    const bearing = Math.atan2(Math.sin(l) * Math.cos(q),
      Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(l));
    return { x: d * Math.sin(bearing), y: d * Math.cos(bearing) };
  }
  function classify(d, accuracy, radius) {
    if (![d, accuracy, radius].every(Number.isFinite) || d < 0 || accuracy < 0 || radius <= 0)
      throw new RangeError('Invalid zone measurements');
    if (d + accuracy <= radius) return 'Inside';
    if (d - accuracy > radius) return 'Outside';
    return 'Uncertain';
  }
  function median(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b), m = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
  }
  return { distance, offset, classify, median };
});
