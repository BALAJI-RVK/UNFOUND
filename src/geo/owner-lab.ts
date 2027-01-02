import type { Feature, FeatureCollection, LineString, Polygon } from 'geojson'

export const ownerLabId = '10000000-0000-4000-8000-000000000003'
export const homeCampusId = '10000000-0000-4000-8000-000000000002'
export const ownerLabBounds: [[number, number], [number, number]] = [[-.003, -.003], [.003, .003]]
export const ownerLabTestPosition: [number, number] = [.0002, -.0002]
// A synthetic grid only. It contains no real campus features or invented heights.
const features: Feature<LineString | Polygon>[] = []
for (let i = -5; i <= 5; i++) {
  const n = i * .0005
  for (const coordinates of [[[n, -.0025], [n, .0025]], [[-.0025, n], [.0025, n]]])
    features.push({ type: 'Feature', properties: { kind: 'path' }, geometry: { type: 'LineString', coordinates } })
}
features.push({ type: 'Feature', properties: { kind: 'green', name: 'Fictional test area' }, geometry: {
  type: 'Polygon', coordinates: [[[-.0025, -.0025], [.0025, -.0025], [.0025, .0025], [-.0025, .0025], [-.0025, -.0025]]],
} })
for (const [name, x, y, w, h] of [
  ['Fictional Lab Hall', 0, .0005, .00030, .00018],
  ['Fictional Studio', -.001, .0004, .00024, .00020],
  ['Fictional Library', .001, .0008, .00034, .00020],
  ['Fictional Gallery', .0007, -.001, .00025, .00018],
] as const) {
  const a = [x - w / 2, y - h / 2], b = [x + w / 2, y - h / 2]
  features.push({ type: 'Feature', properties: { kind: 'building', name }, geometry: {
    type: 'Polygon', coordinates: [[a, b, [x + w / 2, y + h / 2], [x - w / 2, y + h / 2], a]],
  } })
}
export const ownerLabMap: FeatureCollection<LineString | Polygon> = { type: 'FeatureCollection', features }
