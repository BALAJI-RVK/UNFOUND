# Campus map audit

## Scope and evidence

The comparison covers the same Overpass query box, south 16.437, west 80.617, north 16.447, east 80.632. This is an extraction extent, not an approved campus perimeter. Whole OSM ways can extend outside it. The previous snapshot was dated 2027-01-01 15:38:39 UTC. The refreshed Overpass response reports 2027-01-02 06:40:49 UTC. A geometry and tag snapshot is retained in [data/osm/klu-overpass.json](../data/osm/klu-overpass.json), with the exact query and counts in [metadata](../public/maps/klu-osm-metadata.json). Unused contact and contributor metadata are excluded.

The snapshot contains 239 elements, comprising 27 nodes, 210 ways and 2 relations. The import emits 218 features. The remaining elements include non-visual nodes and land uses, a waterway relation and features outside the supported classification. Private/no-access tags are excluded. A point tagged as a building does not establish a footprint.

| Rendered feature class | Previous | Refreshed |
| --- | ---: | ---: |
| Buildings | 100 | 100 |
| Building parts | 0 | 0 |
| Roads | 83 | 83 |
| Pedestrian paths | 0 | 0 |
| Green areas | 12 | 7 |
| Sports grounds | 0 | 6 |
| Water polygons | 2 | 1 |
| Waterway lines | 1 | 1 |
| Other land polygons | 8 | 0 |
| Landmarks | 0 | 18 |
| Entrances | 0 | 1 |
| Campus outline feature | 1 | 1 |
| Total | 207 | 218 |

These are importer classifications, not a survey or a count of physical campus structures. The two snapshots and classifiers differ. The earlier importer read ways only, discarded names and references and counted one `building=no` bus shelter as a building. The refreshed importer classifies it as a landmark and includes the building multipolygon relation [17205561](https://www.openstreetmap.org/relation/17205561). Thus the building count stays at 100. The previous map retained no names or heights; the new extract has 45 named features, including 23 buildings. Eight buildings have height or level tags. Three use an OSM height and five use the explicitly marked 3 m per level estimate.

## Missing detail

- The source has no `building:part` features or pedestrian-class highway ways in this query. Do not infer paths from roads or draw missing buildings from memory. The importer now supports these tags if properly mapped later.
- A building relation was missed by the previous way-only query. The importer stitches outer and inner rings and rejects incomplete geometry. The waterway relation [1270434](https://www.openstreetmap.org/relation/1270434) is a 61-member waterway relation, which is not rendered as a polygon or expanded as a relation here.
- OSM names and refs were dropped by the previous importer and the renderer had no label layer. The new renderer uses locally loaded Inter and symbol collision handling. Labels begin at zoom 15; dense labels can still be hidden. No external glyph server is required.
- Sports areas are now separate from green areas. Mapped libraries, canteens and other named landmarks appear where OSM provides them. Entrance tags alone do not establish public accessibility. No verified indoor plans, floor layouts or access routes are supplied.
- Roads are drawn above building/land fills and below labels, search zones and location indicators. A source tag can be wrong or stale. An owner survey is needed to identify the specific missing blocks, safe pedestrian paths, entrances, statues and accessible public landmarks.

## Updating data

Run `node scripts/import-osm.mjs` to reproduce the reviewed snapshot. Run with `--refresh` only for a deliberate Overpass refresh, then inspect the raw data and diff. The script never updates the candidate boundary. Occasional Overpass requests can be throttled. Do not use proprietary map imagery or trace proprietary maps.

[public/maps/klu-verified-overlay.geojson](../public/maps/klu-verified-overlay.geojson) is an empty, separate overlay for independently verified additions. Each feature requires `kind`, `verification_status: "verified"`, `source_url` (HTTPS), `license` and `verified_at` (YYYY-MM-DD). Include the source attribution in the map before adding a source that requires it. Run `node scripts/check-campus-overlay.mjs` and review source rights and geometry before merging. The validator checks metadata and basic geometry; it cannot verify a survey or license.

OSM data is © OpenStreetMap contributors under [ODbL](https://www.openstreetmap.org/copyright). The map retains linked attribution. The snapshot and derived database carry ODbL obligations. See [OSM attribution guidance](https://wiki.openstreetmap.org/wiki/Using_OpenStreetmap), [building parts](https://wiki.openstreetmap.org/wiki/Key:building:part) and [building levels](https://wiki.openstreetmap.org/wiki/Key:building:levels).

The authoritative campus status remains provisional and unapproved. Map coverage, candidate boundary and safe placement approval are separate decisions.
