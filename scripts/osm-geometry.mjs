// OSM coordinates are longitude/latitude in GeoJSON. Reject incomplete rings.
// Retain only tags used by the importer. Contact and contributor metadata are unnecessary.
export function minimizeSnapshot(data) {
  const allowed = new Set(['type','name','ref','building','building:part','highway','landuse','leisure',
    'natural','waterway','amenity','tourism','historic','entrance','access','height','building:levels','man_made'])
  return { osm3s: { timestamp_osm_base: data.osm3s.timestamp_osm_base, copyright: data.osm3s.copyright },
    elements: data.elements.map(e => {
      const result = { type: e.type, id: e.id }
      for (const key of ['lat','lon','geometry']) if (e[key] !== undefined) result[key] = e[key]
      if (e.members) result.members = e.members.map(m => {
        const member = { type: m.type, ref: m.ref, role: m.role }
        for (const key of ['lat','lon','geometry']) if (m[key] !== undefined) member[key] = m[key]
        return member
      })
      if (e.tags) result.tags = Object.fromEntries(Object.entries(e.tags).filter(([key]) => allowed.has(key)))
      return result
    }) }
}
const points = geometry => Array.isArray(geometry) && geometry.every(p =>
  Number.isFinite(p?.lon) && Number.isFinite(p?.lat)) ? geometry.map(p => [p.lon, p.lat]) : []
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1]
export const closed = ring => ring.length >= 4 && same(ring[0], ring.at(-1))

export function stitchRings(segments) {
  const remaining = segments.map(s => [...s]), rings = []
  while (remaining.length) {
    let ring = remaining.pop()
    if (ring.length < 2) return null
    while (!same(ring[0], ring.at(-1))) {
      const end = ring.at(-1)
      const i = remaining.findIndex(s => same(s[0], end) || same(s.at(-1), end))
      if (i < 0) return null
      let next = remaining.splice(i, 1)[0]
      if (!same(next[0], end)) next = next.reverse()
      ring = ring.concat(next.slice(1))
    }
    if (!closed(ring)) return null
    rings.push(ring)
  }
  return rings
}
export function pointInRing([x, y], ring) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
export function relationGeometry(element) {
  if (element.tags?.type !== 'multipolygon' && element.tags?.type !== 'boundary') return null
  const members = element.members ?? []
  if (members.some(m => m.type === 'relation' && ['outer', 'inner', ''].includes(m.role ?? ''))) return null
  const ways = members.filter(m => m.type === 'way' && ['outer', 'inner', ''].includes(m.role ?? ''))
  if (!ways.length || ways.some(m => points(m.geometry).length < 2)) return null
  const outer = stitchRings(ways.filter(m => m.role !== 'inner').map(m => points(m.geometry)))
  const inner = stitchRings(ways.filter(m => m.role === 'inner').map(m => points(m.geometry)))
  if (!outer?.length || !inner) return null
  const polygons = outer.map(r => [r])
  for (const hole of inner) {
    const index = outer.findIndex(r => pointInRing(hole[0], r))
    if (index < 0) return null
    polygons[index].push(hole)
  }
  return polygons.length === 1 ? { type: 'Polygon', coordinates: polygons[0] } :
    { type: 'MultiPolygon', coordinates: polygons }
}
const numeric = (value, max) => {
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?(?:\s*m)?$/.test(value.trim())) return undefined
  const n = Number.parseFloat(value)
  return n > 0 && n <= max ? n : undefined
}
export function classify(t, geometry, type) {
  if (t.access === 'private' || t.access === 'no') return null
  if (type === 'node') {
    if (t.entrance && t.entrance !== 'no') return 'entrance'
    return t.name && (t.amenity || t.historic || t.tourism || t.man_made) ? 'landmark' : null
  }
  const polygon = ['Polygon', 'MultiPolygon'].includes(geometry.type)
  if (polygon && t['building:part'] && t['building:part'] !== 'no') return 'building_part'
  if (polygon && t.building && t.building !== 'no') return 'building'
  if (polygon && /^(pitch|sports_centre|stadium|track|playground)$/.test(t.leisure ?? '')) return 'sports'
  if (polygon && (t.natural === 'water' || t.leisure === 'swimming_pool')) return 'water'
  if (polygon && (t.leisure === 'garden' || t.leisure === 'park' ||
    /^(grass|meadow|forest|farmland|orchard|recreation_ground)$/.test(t.landuse ?? ''))) return 'green'
  if (t.highway && !polygon) return /^(footway|path|pedestrian|steps|cycleway)$/.test(t.highway) ? 'path' : 'road'
  if (t.waterway && !polygon) return 'waterway'
  if (polygon && (t.amenity || t.historic || t.tourism)) return 'landmark'
  return null
}
export function convertElement(e) {
  const t = e.tags ?? {}
  let geometry
  if (e.type === 'node' && Number.isFinite(e.lon) && Number.isFinite(e.lat))
    geometry = { type: 'Point', coordinates: [e.lon, e.lat] }
  else if (e.type === 'relation') geometry = relationGeometry(e)
  else if (e.type === 'way') {
    const coords = points(e.geometry)
    if (coords.length >= 2) geometry = closed(coords) && !t.highway && !t.waterway ?
      { type: 'Polygon', coordinates: [coords] } : { type: 'LineString', coordinates: coords }
  }
  if (!geometry) return null
  const kind = e.type === 'way' && e.id === 1249411756 && t.amenity === 'university' && geometry.type === 'Polygon'
    ? 'campus' : classify(t, geometry, e.type)
  if (!kind) return null
  const height = numeric(t.height, 500), levels = numeric(t['building:levels'], 100)
  const properties = { kind, osm_type: e.type, osm_id: e.id }
  for (const key of ['name', 'ref', 'building', 'amenity', 'leisure', 'highway', 'entrance', 'access'])
    if (typeof t[key] === 'string') properties[key] = t[key]
  if (height) { properties.height_m = height; properties.height_source = 'osm_height' }
  else if (levels) { properties.height_m = levels * 3; properties.height_source = 'levels_estimate' }
  if (levels) properties.levels = levels
  return { type: 'Feature', id: `${e.type}/${e.id}`, properties, geometry }
}
