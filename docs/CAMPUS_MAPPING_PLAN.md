# Owner field guide

Keep the live boundary provisional. Collect only features you are authorized to survey. Use your own observations or institutionally supplied data with permission to publish. Never trace proprietary imagery or import student records.

## Walk and record

1. Obtain an authorized perimeter and a list of excluded areas from campus facilities. Walk permitted public edges and compare entrances, fences and gaps against the supplied perimeter. Record discrepancies for review. Keep restricted interiors and safety-sensitive notes private.
2. Give each building a stable identifier. Copy the posted name and permitted aliases. Count publicly documented levels, recording whether ground and basements are included. Leave uncertain fields blank. Use one row per public entrance in [the field sheet](building_survey.csv), repeating the building ID. Use a separate row for a verified building point.
3. Stand at a safe public observation point. Record WGS84 latitude, longitude, reported uncertainty, date and source. Repeat on another visit. Flag conflicting fixes and reflections near walls. Do not average guesses or infer a building center from an entrance. Use an authorized footprint survey for wall corners that cannot be observed safely.
4. Walk each public path between junctions. Note stairs, crossings, accessible entrances, temporary closures and missing links. Outline open grounds and gardens only where the edge is known. Mark signs and landmarks as points. Record waterways, traffic, construction, residences, private rooms and other unsuitable areas separately for institutional review. Never enter restricted areas to finish a survey.

## Check before release

Keep unreviewed data outside the public repository. Have a second reviewer compare names, access, entrance orientation, floor counts and shapes against a site visit and authorized records. Validate ranges, coordinate order, unique IDs, closed non-intersecting rings, holes, path connectivity and campus containment. Resolve disputed points or omit them. A phone accuracy estimate cannot certify a boundary.

Convert reviewed rows to a GeoJSON FeatureCollection. GeoJSON uses **longitude, latitude** in that order. Use Point for entrances and landmarks, LineString for paths and Polygon or MultiPolygon for grounds and footprints. Keep a stable feature ID, kind, name, source and review date. Retain the private exclusion layer separately. Export only allowed properties after checking the schema in `scripts/check-campus-overlay.mjs`.

Load the reviewed public subset into the existing `public/maps/klu-verified-overlay.geojson` source. Keep OSM attribution, compare the overlay with the base layer at multiple zooms in both views and check on a phone. Associate a building marker only after independent verification. Keep publication policy, exclusions and authoritative PostGIS geometry under separate approval. Roll back a bad overlay by restoring the previous reviewed file. Detailed indoor maps and measured 3D models can wait.

For each overlay feature, supply `verification_status` set to `verified`, an authorized HTTPS `source_url`, `license`, `verified_at` (YYYY-MM-DD) and `kind` (building, path, green, sports, landmark or entrance). Run `node scripts/check-campus-overlay.mjs` before review. This checks file structure only.
