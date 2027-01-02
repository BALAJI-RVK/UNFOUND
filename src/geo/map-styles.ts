import type { StyleSpecification } from 'maplibre-gl'
import { ownerLabMap } from './owner-lab.ts'

export type MapStyle = 'architectural' | 'editorial'
export function previewStyle(value: string | null, development: boolean): MapStyle {
  return development && value === 'architectural' ? 'architectural' : 'editorial'
}
const palettes = {
  architectural: ['#f2eee4','#d7e1ca','#d3e0e5','#e4d9c6','#a39884','#fffaf0','#c6bca9','#39362f'],
  editorial: ['#f5f3eb','#dce4d4','#d2dfe8','#e6e3d9','#69695f','#fffdf5','#9a988d','#262923'],
} as const
export function mapStyle(style: MapStyle, ownerLab = false): StyleSpecification {
  const [ground, green, water, building, outline, road, edge, ink] = palettes[style]
  const empty = { type: 'FeatureCollection' as const, features: [] }
  const kind = (value: string): ['==', ['get', 'kind'], string] => ['==', ['get', 'kind'], value]
  return {
    version: 8,
    sources: {
      osm: ownerLab ? { type: 'geojson', data: ownerLabMap } : { type: 'geojson', data: '/maps/klu-osm.geojson',
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' },
      overlay: { type: 'geojson', data: ownerLab ? empty : '/maps/klu-verified-overlay.geojson' },
      zones: { type: 'geojson', data: empty }, halo: { type: 'geojson', data: empty },
      accuracy: { type: 'geojson', data: empty },
    },
    // No glyph URL is needed. MapLibre draws labels using locally loaded fonts.
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': ground } },
      { id: 'green', type: 'fill', source: 'osm', filter: kind('green'), paint: { 'fill-color': green } },
      { id: 'sports', type: 'fill', source: 'osm', filter: kind('sports'), paint: { 'fill-color': '#c7d9bf', 'fill-outline-color': '#9bab91' } },
      { id: 'water', type: 'fill', source: 'osm', filter: kind('water'), paint: { 'fill-color': water } },
      { id: 'waterway', type: 'line', source: 'osm', filter: kind('waterway'), paint: { 'line-color': water, 'line-width': 4 } },
      { id: 'buildings', type: 'fill', source: 'osm', filter: ['in', ['get', 'kind'], ['literal', ['building','building_part']]],
        paint: { 'fill-color': building, 'fill-outline-color': outline } },
      { id: 'roads-edge', type: 'line', source: 'osm', filter: kind('road'),
        paint: { 'line-color': edge, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 18, 14] } },
      { id: 'roads', type: 'line', source: 'osm', filter: kind('road'),
        paint: { 'line-color': road, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 1, 18, 11] } },
      { id: 'paths', type: 'line', source: 'osm', filter: kind('path'),
        paint: { 'line-color': road, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1, 19, 4] } },
      { id: 'verified-overlay-fill', type: 'fill', source: 'overlay', filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': building, 'fill-outline-color': outline } },
      { id: 'verified-overlay', type: 'circle', source: 'overlay', filter: ['==', ['geometry-type'], 'Point'],
        paint: { 'circle-color': ink, 'circle-radius': 3 } },
      { id: 'verified-overlay-lines', type: 'line', source: 'overlay', filter: ['==', ['geometry-type'], 'LineString'],
        paint: { 'line-color': outline, 'line-width': 2 } },
      { id: 'place-labels', type: 'symbol', source: 'osm', minzoom: 15,
        filter: ['all', ['any', ['has', 'name'], ['has', 'ref']], ['in', ['get', 'kind'], ['literal', ['building','landmark','green','sports','entrance']]]],
        layout: { 'text-field': ['coalesce', ['get', 'name'], ['get', 'ref']], 'text-font': ['Inter', 'sans-serif'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 18, 13], 'text-max-width': 9,
          'symbol-sort-key': ['case', ['==', ['get', 'kind'], 'landmark'], 0, ['==', ['get', 'kind'], 'building'], 1, 2],
          'text-padding': 5, 'text-optional': true },
        paint: { 'text-color': ink, 'text-halo-color': ground, 'text-halo-width': 1.5 } },
      { id: 'road-labels', type: 'symbol', source: 'osm', minzoom: 17.5,
        filter: ['all', ['==', ['get', 'kind'], 'road'], ['has', 'name']],
        layout: { 'symbol-placement': 'line', 'symbol-spacing': 250, 'text-field': ['get', 'name'],
          'text-font': ['Inter', 'sans-serif'], 'text-size': 10, 'text-padding': 6 },
        paint: { 'text-color': ink, 'text-halo-color': ground, 'text-halo-width': 1.5 } },
      { id: 'overlay-labels', type: 'symbol', source: 'overlay', minzoom: 15, filter: ['has', 'name'],
        layout: { 'text-field': ['get', 'name'], 'text-font': ['Inter', 'sans-serif'], 'text-size': 12,
          'text-padding': 5, 'text-optional': true },
        paint: { 'text-color': ink, 'text-halo-color': ground, 'text-halo-width': 1.5 } },
      { id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': ['case', ['==', ['get', 'provisional'], true], '#906c2f', '#bd4029'], 'fill-opacity': ['case', ['get', 'selected'], 0.13, 0.05] } },
      { id: 'zone-line', type: 'line', source: 'zones', paint: { 'line-color': ['case', ['==', ['get', 'provisional'], true], '#906c2f', '#bd4029'], 'line-opacity': ['case', ['get', 'selected'], 1, 0.55], 'line-width': ['case', ['get', 'selected'], 2.5, 1] } },
      { id: 'zone-halo', type: 'line', source: 'halo', paint: { 'line-color': '#bd4029', 'line-width': 1, 'line-opacity': 0.6, 'line-dasharray': [3, 3] } },
      { id: 'accuracy-fill', type: 'fill', source: 'accuracy', paint: { 'fill-color': '#286be0', 'fill-opacity': 0.15 } },
      { id: 'accuracy-line', type: 'line', source: 'accuracy', paint: { 'line-color': '#286be0', 'line-width': 1 } },
    ],
  }
}
