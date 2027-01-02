# Geolocation and mapping

## Phase 3 source and coverage

The proposed campus is KL University's Vaddeswaram, Guntur District campus. The [university handbook](https://www.kluniversity.in/bt/pdf/bthand.pdf) lists Green Fields, Vaddeswaram. The [OSM university way 1249411756](https://www.openstreetmap.org/way/1249411756) is a closed way tagged `amenity=university`, `barrier=wall`, and named Koneru Lakshmaiah Education Foundation. Its location agrees with the published address and a [geotagged campus photograph](https://commons.wikimedia.org/wiki/File:KL_University_Seminar_Hall.jpg). This is a **provisional candidate**, with no institutional survey or approval of its perimeter. It may include inaccessible areas or omit campus land.

The local extract in `public/maps/klu-osm.geojson` contains mapped OSM ways, selected nodes and supported multipolygon relations. Snapshot time and query are in `klu-osm-metadata.json`. The extract includes mapped buildings, roads, land use and water features. Coverage varies. Absence of a feature does not establish absence on the ground. The query can return entire ways extending beyond its bounds. The map limits panning to the extract area. No floor plans or verified public-access areas are available. See [the campus map audit](CAMPUS_MAP_AUDIT.md) for coverage and import limitations.

The data is © OpenStreetMap contributors, available under the [ODbL](https://www.openstreetmap.org/copyright). The map displays linked attribution. The extracted database and adaptations remain subject to ODbL obligations. Review those obligations before redistribution. Rebuild from the reviewed snapshot with `node scripts/import-osm.mjs`. Refresh deliberately with `node scripts/import-osm.mjs --refresh` and review the data diff. The importer does not change the candidate boundary. The Overpass endpoint is for occasional research queries and may rate-limit requests.

## Rendering and hosting

MapLibre GL JS renders a local GeoJSON snapshot, with the approved neutral palette, photographic markers, meter-based search zones, scale and attribution. No public tile requests, paid keys or runtime map services are used. The renderer is loaded on demand. The [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) prohibits bulk tile downloading and offline prefetch from the standard tile server.

[PMTiles](https://docs.protomaps.com/pmtiles/) is a useful future option for larger extracts. It packages tiles in a read-only archive, read through HTTP range requests. Hosting needs correct range responses and CORS when cross-origin. A compatible licensed extract, vector style, archive generation and hosting must be evaluated before adoption. For this small snapshot, local GeoJSON avoids an additional protocol and hosting setup. No PMTiles service has been provisioned.

## Search areas and boundary

`src/geo/campus.ts` contains the configurable provisional boundary and fictional demo zone centers. Coordinates are WGS84 longitude, latitude. Demo search zones are sampled within the candidate polygon and have no corresponding private hiding points. The public marker represents the area center. Production must store private hiding points separately and expose only independently chosen public zones.

The default outdoor radius is 30 m, with a suggested 25–50 m range and an adjustable 5–100 m range. Haversine distance and spherical destinations construct and measure zones independently of zoom. Distance to the area is max(0, center distance minus radius). The uncertainty circle is inside, outside or overlapping the zone, yielding Inside, Outside or Uncertain. A device estimate larger than the selected radius triggers a warning.

The client checks polygon coverage and samples 64 points around the zone. This is a preview and can miss narrow boundary crossings. It is not a security control. Production must use validated geometry and authoritative PostGIS checks for the entire zone, permitted placement and privacy. Approval of the boundary and safe public areas remains outstanding.

Indoor hunts use fictional building, floor and optional room hints. No room-level GPS or floor plans are inferred. Clues and discovery codes remain the primary discovery mechanism.

## Location lifecycle

Demo mode starts with an explicitly simulated position. In live mode, Explore checks browser permission and starts a high-accuracy watch when granted, or requests permission once when appropriate. An Enable location action is available when a gesture is needed. Permission denial, timeout and unavailable location leave the non-sensitive map and list controls available. Monitoring stops on route changes, when the page is hidden, or when Stop location is selected. The camera moves only for a selected zone or an explicit centering action.

The latest fix stays in memory. Guest eligibility sends a fix to the trusted access gateway for server-side PostGIS validation. A guest session is rechecked on significant movement or increased uncertainty after at least one minute, and at least every five minutes when fixes continue. Ineligible guests can be rechecked after moving 25 m or after five minutes, with the same one-minute minimum. Loss of location closes local guest access. No continuous location history is retained by the application. Browser or OS location providers may independently use network services. GPS is a proximity signal, not proof of identity or discovery.

Device-reported horizontal accuracy is an estimate, not surveyed ground truth. GPS does not verify identity or a discovery. Test outdoors, near buildings and indoors with multiple phones and surveyed reference points before setting production thresholds. The standalone Campus Location Lab documents Android USB loopback testing. No real-device field measurements or campus access approvals are available yet.

## References

- [MapLibre Vite worker setup](https://maplibre.org/maplibre-gl-js/docs/#esm)
- [MapLibre GeoJSON source specification](https://maplibre.org/maplibre-style-spec/sources/)
- [Browser watchPosition](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation/watchPosition)
- [PMTiles hosting](https://docs.protomaps.com/pmtiles/cloud-storage)
