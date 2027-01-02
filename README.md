# UNFOUND

UNFOUND is a mobile-first, campus-exclusive platform for physical treasure hunting and creative sharing, initially designed for KL University.

## Development status

Phase 6C simplifies treasure placement and adds verified-building map markers and early PWA install-prompt capture. The real campus remains provisional. See [Phase 6C verification and Android testing](docs/PHASE_6C.md).

Phase 4C connects the frontend to the designated Supabase development project when configured. Invitation-based authentication, campus membership, treasure workflows, trusted images and moderation use server-authorized services. Campus geography remains provisional and publishing is disabled for it. See [Phase 4C](docs/PHASE_4C.md), [Phase 4B](docs/PHASE_4B.md) and [Phase 4A verification](docs/PHASE_4A_VERIFICATION.md).

The React frontend supports interactive treasure exploration, creation, claims, archives, personal management and moderation using fictional demo data. MapLibre renders a locally served OpenStreetMap extract of the proposed Vaddeswaram campus. The boundary is provisional and awaits owner approval. A standalone Campus Location Lab supports real device GPS experiments.

Set `VITE_APP_MODE=demo` to use the in-memory demo. It starts as a student. Open Profile and select **Switch demo account** to try the second student or administrator. Publish as one student and claim as the other using the displayed demo code. Demo changes and selected images reset on refresh. Demo authorization is simulated.

Location defaults to a labelled simulation. Use **Location options → Use device location** to request a device fix in a secure context. Map data is local and location histories are not retained. See [Geolocation](docs/GEOLOCATION.md) for source, coverage, limitations and field testing.

## Run the frontend

Use a supported Node.js LTS release, such as Node 22.22 or later in the 22 series, or Node 24.

```powershell
npm ci
npm run dev
```

Open http://localhost:5173. Run the checks with

```powershell
npm test
npm run lint
npm run build
npx playwright install chromium
npm run test:browser
```

For live mode, set the approved project's URL and publishable key in the ignored `.env.local` using the names in `.env.example`. Never put a service-role key or secret in a `VITE_` variable. A configured URL or key selects live mode automatically. See [Phase 4C](docs/PHASE_4C.md) for setup and hosted verification.

## Repository layout

- `src/` contains the frontend foundation and feature routes.
- `public/artworks/` contains curated Stitch sample artwork.
- `public/maps/` contains the attributed OSM extract and source metadata.
- `docs/` contains product, architecture, security, geospatial and design documentation.
- `prototypes/gps-test/` contains the standalone location lab and its instructions.
- `.agents/skills/` contains project development skills.

Google Stitch is the design tool and Codex is the development agent. See [AGENTS.md](AGENTS.md) for development guidelines and [the design system](docs/DESIGN_SYSTEM.md) for approved tokens and routes.

The original Stitch ZIP and extracted reference files remain local. They contain repeated images and sample profile information. Curated artwork and design guidance are tracked in the repository.
