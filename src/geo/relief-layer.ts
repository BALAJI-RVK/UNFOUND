import type { Map as LibreMap } from 'maplibre-gl'

// Loaded only for the optional perspective view. Heights come from the OSM extract.
export function enableRelief(map: LibreMap, reducedMotion: boolean) {
  if (!map.getLayer('building-height')) map.addLayer({
    id: 'building-height', type: 'fill-extrusion', source: 'osm',
    filter: ['all', ['in', ['get', 'kind'], ['literal', ['building', 'building_part']]], ['has', 'height_m']],
    paint: {
      'fill-extrusion-color': ['case', ['==', ['get', 'height_source'], 'osm_height'], '#e6e3d9', '#d3c5ad'],
      'fill-extrusion-height': ['get', 'height_m'], 'fill-extrusion-opacity': 0.85,
    },
  }, 'place-labels')
  map.easeTo({ pitch: 35, duration: reducedMotion ? 0 : 300 })
}
export function disableRelief(map: LibreMap, reducedMotion: boolean) {
  if (map.getLayer('building-height')) map.removeLayer('building-height')
  map.easeTo({ pitch: 0, duration: reducedMotion ? 0 : 300 })
}
