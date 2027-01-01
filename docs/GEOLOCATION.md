# Geolocation and mapping

## Campus data

Obtain a surveyed or institution approved GeoJSON Polygon or MultiPolygon in WGS84 longitude, latitude order. Validate geometry, record source and approval, and version changes. No KL University boundary, building coordinates or floor plans have been supplied. Use synthetic fixtures for development only.

MapLibre renders an approved basemap and public search areas. OSM data requires attribution and license compliance. PMTiles can serve a bounded archive through HTTP range requests from approved hosting. Do not assume public OSM tile servers permit bulk downloads or offline caching. Validate archive licensing, coverage, hosting and range response behavior.

## Placement and discovery

For outdoor placement, validate the private point and public search area against the approved boundary and permitted areas on the server. A creator may select a public area manually. Avoid deriving a publicly visible circle directly from the private point, since its center reveals the hiding spot. Publish an independently selected area containing the placement and check containment privately. Enforce safe public access through moderation.

Evaluate radii from 5 to 100 meters with real devices and campus conditions before setting production limits. Device reported accuracy is an uncertainty estimate in meters. Compare the uncertainty region with the zone and show an uncertain result when they overlap. GPS supports navigation and evidence only. It cannot prove identity or discovery.

Use PostGIS geometry validation and ST_Covers for boundary inclusion. Use geography with ST_DWithin or ST_Distance for meter calculations. Avoid treating degrees as meters. Test edge points, invalid polygons, coordinate order and distances against known fixtures.

Indoor hunts use approved building and floor identifiers and optional permitted room hints. GPS cannot reliably identify rooms or floors. Never require indoor coordinates. On denied permission, unavailable location or poor accuracy, allow manual map selection and clue based discovery.

Request location only on user action. Do not continuously collect or retain location histories. Keep private coordinates out of public APIs, logs, analytics and cached responses. Retain placement coordinates only as long as needed for the hunt and moderation.

## Field validation

With campus permission, test multiple phones outdoors, near buildings and indoors. Record consented test observations without student trails. Compare reported accuracy with known reference points, test each candidate radius and document false inclusion and exclusion. Require review before setting radius or accuracy thresholds.
