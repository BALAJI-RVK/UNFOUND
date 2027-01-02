# Architecture proposal

## Phase 7A

Follow the [product principles](PRD.md) by keeping directory maintenance independent of publication. The transactional publisher resolves campus-scoped names, creates unverified references when needed and projects the supplied labels. Only independently positioned, verified buildings get a map marker. MapLibre continues to use the same data for both views. See the [survey plan](CAMPUS_MAPPING_PLAN.md).

## Phase 5A.3 access revision

The access gateway issues short-lived, campus-scoped guest capabilities after PostGIS proximity checks. Supabase Auth remains closed to public and anonymous signup and manages permanent creator and administrator accounts. Manual invitations use trusted Auth administration. See [Phase 5A.3](PHASE_5A3_ACCESS.md).

## Status

The architecture is approved. The demo frontend remains separate from the deployed development database and image service. Phase 4B decisions and verification are recorded in [PHASE_4B.md](PHASE_4B.md). Use a small modular client and managed backend.

## System

~~~mermaid
flowchart TD
  U[Student PWA] --> A[Supabase Auth]
  U --> P[Restricted data API / RPC]
  P --> D[(PostgreSQL + PostGIS)]
  U --> V[Trusted upload and claim handlers]
  V --> D
  V --> S[Private Supabase Storage]
  U --> M[MapLibre map]
  M --> T[Approved PMTiles source]
  C[Cloudflare Pages static hosting] --> U
  R[Moderator] --> V
~~~

Cloudflare Pages serves the Vite static build. Supabase Auth issues sessions. Browser access uses a publishable key and RLS restricted views or functions. Trusted handlers validate uploads and claims. Prefer transactional database functions for claim state changes and spatial validation. Use a server function for secret verification and image decoding. Choose Supabase Edge Functions for these handlers subject to runtime and image processing validation. If decoding cannot be safely supported, evaluate a separate trusted processor for approval.

## Technology decisions

| Component | Recommendation and trade-off |
|---|---|
| React, Vite, TypeScript | Retain. Static SPA deployment is simple. Server rendering adds operational complexity and is not required for private campus content. |
| Tailwind, Motion, Radix | Retain. Use design tokens from approved Stitch work, Radix for accessible primitives, Motion only for purposeful transitions. Test accessibility in context. |
| Supabase and PostgreSQL/PostGIS | Retain. One relational source for claims, memberships and spatial validation. RLS requires careful policy testing. Separate services offer control at greater operational cost. |
| MapLibre, OSM, GeoJSON, PMTiles | Retain. MapLibre renders, OSM supplies licensed data, GeoJSON exchanges boundaries and PMTiles packages tiles. MapLibre does not supply a tile service. Select licensed tile hosting and attribution before launch. |
| TanStack Query, Zod | Retain for server state and validation. Keep database validation authoritative and avoid a second state framework. |
| WebP | Compress in browser where supported, validate and re-encode on trusted server. Client compression is not a security boundary. |
| Vitest, Playwright | Retain for unit and browser tests. Add database policy tests and real device location trials. |
| Cloudflare Pages, PWA | Retain Pages for static delivery. Cloudflare currently recommends Workers for new projects, but Pages remains the proposed choice. Use a manifest and service worker with conservative caching. |

## Boundaries and deployment

~~~mermaid
flowchart LR
  Client[Authenticated client] --> Safe[Approved projections]
  Client --> Handler[Trusted handlers]
  Safe --> DB[(Public data and RLS)]
  Handler --> Private[(Private coordinates and code verifiers)]
  Handler --> DB
~~~

Use separate modules for auth, exploration, creation, claims, history and moderation. Keep private tables outside exposed schemas and revoke direct access. Publish only approved search geometry. Never put service keys in browser bundles. Use versioned database migrations and generated types once implementation is approved. Avoid caching authenticated responses in service workers.

## Verification and sources

Official documentation reviewed for capabilities, not a deployed compatibility test. Context7 was unavailable. Sources include [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase Auth](https://supabase.com/docs/guides/auth), [PostGIS](https://postgis.net/docs/), [MapLibre](https://maplibre.org/maplibre-gl-js/docs/), [PMTiles](https://docs.protomaps.com/pmtiles/), [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) and [Cloudflare framework guidance](https://developers.cloudflare.com/pages/framework-guides/). Verify runtime versions, costs and provider terms again at deployment.

Additional references include [Vite](https://vite.dev/guide/), [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/overview), [Playwright emulation](https://playwright.dev/docs/emulation), [geolocation accuracy](https://developer.mozilla.org/en-US/docs/Web/API/GeolocationCoordinates/accuracy) and [PWA installation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).
