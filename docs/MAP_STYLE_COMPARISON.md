# Map style comparison

## Preview

Run `npm run dev` in demo mode and open `/explore?mapStyle=architectural`, `/explore?mapStyle=editorial` or `/explore?mapStyle=relief`. The development-only selector also switches styles. Production ignores the parameter and retains the standard flat 2D style. All previews use the same local dataset and initial center and zoom. No final style has been approved.

The screenshots below show the actual demo UI at 390 and 1440 pixels. The red areas are fictional treasure search zones and blue is simulated device uncertainty. Neither represents a surveyed hiding point.

| Style | Mobile | Desktop |
| --- | --- | --- |
| A · Architectural Campus | [390 px](screenshots/map-refinement/architectural-390.png) | [1440 px](screenshots/map-refinement/architectural-1440.png) |
| B · Editorial Cartography | [390 px](screenshots/map-refinement/editorial-390.png) | [1440 px](screenshots/map-refinement/editorial-1440.png) |
| C · Subtle 2.5D | [390 px](screenshots/map-refinement/relief-390.png) | [1440 px](screenshots/map-refinement/relief-1440.png) |

A uses warm surfaces and muted greens. Its light outlines can fade on small screens. B uses stronger building outlines and restrained colors to distinguish structures and labels. C uses MapLibre fill extrusions only for tagged heights or levels. Level-based estimates are tan, using 3 m per level. Unknown heights remain flat. OSM height tags are source-reported, with no independent survey verification. The tilted view can obscure labels and adds rendering cost.

**Recommendation** B is the preferred candidate for legibility and a flat, navigable campus view. Keep the current 2D default until the owner selects a style. The previews do not create missing pedestrian paths or verified entrances.

## Technology choices

| Approach | Detail and licensing | Maintenance and cost |
| --- | --- | --- |
| Existing MapLibre GL JS + local GeoJSON | Existing OSM extract, ODbL attribution; MapLibre BSD-3-Clause. Native symbols and extrusions. | No map service or key. Small extract is easy to review; WebGL and local font rendering consume device resources. |
| [OpenFreeMap](https://openfreemap.org/) | OSM-derived vector tiles and styles. Check source attribution and service terms. | Useful for wider coverage; external availability and network traffic matter. Self-hosting requires tile generation and hosting. |
| [Protomaps / PMTiles](https://docs.protomaps.com/pmtiles/) | Single-file vector tile archives, with licensing inherited from the data. [Implementation](https://github.com/protomaps/pmtiles) is BSD-3-Clause. | Range-request hosting and CORS are needed. Larger regional datasets may benefit; archive generation and style maintenance add work. |
| [OpenMapTiles](https://github.com/openmaptiles/openmaptiles) | Vector tile schema and tools. Review code, schema and data licenses separately. | More complete vector styling, with a tile build and hosting pipeline. Existing campus extract does not yet justify it. |
| Campus wayfinding data | Independently verified overlays can carry safe paths and entrances. No private floor plans are inferred. | Requires campus-owner validation, rights review and upkeep. No new paid infrastructure. |

The map uses no external runtime tile, glyph or geocoding service. Compare [MapLibre layers](https://maplibre.org/maplibre-style-spec/layers/) and [PMTiles hosting](https://docs.protomaps.com/pmtiles/cloud-storage) before any future change.

## Performance observations

[Raw comparison](screenshots/map-refinement/performance-comparison.json) measures map idle from navigation in local Vite using cold Chromium contexts and SwiftShader. Each normal row has three samples. The first navigation may include Vite optimization. These are software-rendered desktop measurements, not phone benchmarks.

| Revision | Viewport / CPU | Map idle samples (ms) | GeoJSON bytes |
| --- | --- | --- | ---: |
| 94f1c94 | 390 / 1× | 54161, 1288, 1221 | 69994 |
| Phase 5A.4 | 390 / 1× | 18320, 2931, 2686 | 86761 |
| 94f1c94 | 1440 / 1× | 1357, 1361, 1303 | 69994 |
| Phase 5A.4 | 1440 / 1× | 5073, 4814, 4183 | 86761 |
| 94f1c94 | 390 / 4× CPU | 4261 | 69994 |
| Phase 5A.4 | 390 / 4× CPU | 5022 | 86761 |

The richer labels and additional map sources increase idle time in this environment. The measurement includes application and rendering startup, so it does not isolate label cost. Main-thread decoded resources exclude worker requests. CPU throttling is an approximation and does not reproduce mobile GPU or thermal behavior. Real-device tests are still needed.

Run `node scripts/capture-map-previews.mjs` to recapture the previews. Run `node scripts/measure-map-comparison.mjs` for a fresh comparison against 94f1c94. The scripts require the installed Playwright Chromium browser and use local ports 4187 and 4188.
