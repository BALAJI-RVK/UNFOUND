'use strict';
const $ = id => document.getElementById(id);
const G = LabGeo;
let samples = [], reference = null, watch = null, interval = null, deadline = null;
let acquisition = null, running = false, generation = 0, started = 0, firstMs = null;
let runConfig = null;
const meters = n => n == null ? '—' : n.toFixed(1) + ' m';
const radius = () => Number($('radius').value);
const status = message => { $('status').textContent = message; };
function controls() {
  $('start').disabled = running;
  $('stop').disabled = !running;
  for (const id of ['mode', 'environment', 'duration', 'high']) $(id).disabled = running;
  $('reference').disabled = !samples.length;
  $('export').disabled = running || !samples.length;
}
function finish(message) {
  generation++;
  running = false;
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
  clearInterval(interval); clearTimeout(deadline); clearTimeout(acquisition);
  interval = deadline = acquisition = null;
  controls(); status(message);
}
function reset() {
  finish('Reset. Ready to start.');
  samples = []; reference = null; firstMs = null; runConfig = null;
  render(); controls();
}
function add(p, accuracy) {
  if (!Number.isFinite(accuracy) || accuracy < 0) return;
  try { G.distance(p, p); } catch { return; }
  if (!samples.length) {
    firstMs = performance.now() - started;
    reference = { ...p };
    clearTimeout(acquisition);
    deadline = setTimeout(() => finish('Collection complete.'), runConfig.duration * 1000);
  }
  samples.push({ ...p, accuracy, elapsedMs: performance.now() - started });
  status((runConfig.mode === 'sim' ? 'Simulation running.' : 'Collecting device locations.') +
    (accuracy > 50 ? ' Reported accuracy is poor for small zones.' : ''));
  render(); controls();
}
function start() {
  if (running) return;
  if ($('mode').value === 'real' && (!window.isSecureContext || !navigator.geolocation)) {
    status('Device location requires a secure context and browser support. Use localhost, HTTPS or simulation.');
    return;
  }
  samples = []; reference = null; firstMs = null;
  runConfig = { mode: $('mode').value, environment: $('environment').value,
    duration: Number($('duration').value), highAccuracy: $('high').checked };
  running = true; started = performance.now();
  const token = ++generation;
  controls(); render();
  status(runConfig.mode === 'sim' ? 'Starting synthetic samples.' : 'Waiting for permission and first fix.');
  if (runConfig.mode === 'sim') {
    let tick = 0;
    const sample = () => {
      const t = tick++;
      // Synthetic positions around (0, 0), unrelated to any campus.
      add({ lat: Math.sin(t * .7) * .00012, lon: Math.sin(t * .39) * .00018 }, 4 + (t % 5) * 2);
    };
    sample(); interval = setInterval(sample, 1000);
    return;
  }
  acquisition = setTimeout(() => finish('No first fix after 30 seconds. Check permission and location availability.'), 30000);
  try {
    watch = navigator.geolocation.watchPosition(pos => {
      if (running && token === generation)
        add({ lat: pos.coords.latitude, lon: pos.coords.longitude }, pos.coords.accuracy);
    }, err => {
      if (!running || token !== generation) return;
      if (err.code === 1) finish('Location permission denied. Allow it in browser settings or use simulation.');
      else if (err.code === 2) finish('Location unavailable. Check device location services or use simulation.');
      else status('Location timed out. Waiting for another fix. Stop to end the test.');
    }, { enableHighAccuracy: runConfig.highAccuracy, maximumAge: 0, timeout: 15000 });
  } catch {
    finish('Location request failed. Check browser support and secure context.');
  }
}
function draw() {
  const group = $('drawing');
  group.replaceChildren();
  const ns = 'http://www.w3.org/2000/svg';
  function shape(tag, attrs, content) {
    const el = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    if (content) el.textContent = content;
    group.append(el);
  }
  const points = reference ? samples.map(p => ({ ...G.offset(reference, p), accuracy: p.accuracy })) : [];
  const extent = Math.max(radius(), ...points.map(p => Math.hypot(p.x, p.y) + p.accuracy), 1);
  const scale = 110 / extent, cx = 160, cy = 128;
  shape('path', { d: 'M 18 128 H 302 M 160 12 V 244', stroke: '#334155', fill: 'none' });
  shape('circle', { cx, cy, r: radius() * scale, fill: '#7de4cc', 'fill-opacity': '.08', stroke: '#7de4cc', 'stroke-width': 2 });
  for (const p of points) shape('circle', { cx: cx + p.x * scale, cy: cy - p.y * scale, r: 2, fill: '#80aaff' });
  if (points.length) {
    const p = points[points.length - 1], x = cx + p.x * scale, y = cy - p.y * scale;
    shape('circle', { cx: x, cy: y, r: p.accuracy * scale, fill: '#80aaff', 'fill-opacity': '.2', stroke: '#80aaff' });
    shape('circle', { cx: x, cy: y, r: 5, fill: '#ffd477', stroke: '#111b29' });
  }
  shape('path', { d: 'M 154 128 H 166 M 160 122 V 134', stroke: '#7de4cc', 'stroke-width': 2 });
  shape('text', { x: 12, y: 265, fill: '#b2c2d5', 'font-size': 11 }, 'Reference + · scale ' + (1 / scale).toFixed(2) + ' m/px');
}
function render() {
  const p = samples[samples.length - 1];
  const acc = samples.map(s => s.accuracy);
  const drift = samples.map(s => G.distance(samples[0], s));
  $('lat').textContent = p ? p.lat.toFixed(6) : '—';
  $('lon').textContent = p ? p.lon.toFixed(6) : '—';
  $('accuracy').textContent = p ? meters(p.accuracy) : '—';
  $('count').textContent = samples.length;
  $('first').textContent = firstMs === null ? '—' : (firstMs / 1000).toFixed(2) + ' s';
  $('stats').textContent = acc.length ? [Math.min(...acc), G.median(acc), Math.max(...acc)].map(n => n.toFixed(1)).join(' / ') + ' m' : '—';
  $('drift').textContent = p ? meters(drift[drift.length - 1]) : '—';
  $('maxDrift').textContent = p ? meters(Math.max(...drift)) : '—';
  $('radiusValue').textContent = radius() + ' m';
  const d = p && reference ? G.distance(reference, p) : null;
  $('classification').textContent = d === null ? 'No reading' : G.classify(d, p.accuracy, radius()) + ' · ' + meters(d) + ' from reference';
  draw();
}
function exportSummary() {
  if (running || !samples.length) return;
  const acc = samples.map(s => s.accuracy), drift = samples.map(s => G.distance(samples[0], s));
  const counts = { Inside: 0, Outside: 0, Uncertain: 0 };
  for (const s of samples) counts[G.classify(G.distance(reference, s), s.accuracy, radius())]++;
  const summary = { version: 1, ...runConfig, radiusMeters: radius(), sampleCount: samples.length,
    firstFixMs: Math.round(firstMs), accuracyMeters: { min: Math.min(...acc), median: G.median(acc), max: Math.max(...acc) },
    driftFromFirstFixMeters: { final: drift[drift.length - 1], max: Math.max(...drift) }, classificationCounts: counts };
  const url = URL.createObjectURL(new Blob([JSON.stringify(summary, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = 'unfound-location-summary.json';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('start').addEventListener('click', start);
$('stop').addEventListener('click', () => finish('Collection stopped.'));
$('reset').addEventListener('click', reset);
$('radius').addEventListener('input', render);
$('reference').addEventListener('click', () => {
  if (samples.length) { const p = samples[samples.length - 1]; reference = { lat: p.lat, lon: p.lon }; render(); }
});
$('export').addEventListener('click', exportSummary);
window.addEventListener('pagehide', () => { if (running) finish('Collection stopped.'); });
controls(); render();
