# UNFOUND

UNFOUND is a mobile-first, campus-exclusive platform for physical treasure hunting and creative sharing, initially designed for KL University.

## Development status

The React frontend supports interactive treasure exploration, creation, claims, archives, personal management and moderation using fictional demo data. The approved architecture and Stitch design system are documented. A standalone Campus Location Lab supports real device GPS experiments.

The demo starts as a student. Open Profile and select **Switch demo account** to try the second student or administrator. Publish as one student and claim as the other using the displayed demo code. Demo changes and selected images live in memory and reset on refresh. Authentication and authorization are simulations and provide no production security. No backend or real map service is connected.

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
node --test .\prototypes\gps-test\geo.test.cjs
```

## Repository layout

- `src/` contains the frontend foundation and feature routes.
- `public/artworks/` contains curated Stitch sample artwork.
- `docs/` contains product, architecture, security, geospatial and design documentation.
- `prototypes/gps-test/` contains the standalone location lab and its instructions.
- `.agents/skills/` contains project development skills.

Google Stitch is the design tool and Codex is the development agent. See [AGENTS.md](AGENTS.md) for development guidelines and [the design system](docs/DESIGN_SYSTEM.md) for approved tokens and routes.

The original Stitch ZIP and extracted reference files remain local. They contain repeated images and sample profile information. Curated artwork and design guidance are tracked in the repository.
