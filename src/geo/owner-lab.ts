import type { Feature, FeatureCollection, LineString, Polygon } from 'geojson'

export const ownerLabId = '10000000-0000-4000-8000-000000000003'
export const homeCampusId = '10000000-0000-4000-8000-000000000002'
export const ownerLabBounds: [[number, number], [number, number]] = [[-.003, -.003], [.003, .003]]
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
export const ownerLabMap: FeatureCollection<LineString | Polygon> = { type: 'FeatureCollection', features }
