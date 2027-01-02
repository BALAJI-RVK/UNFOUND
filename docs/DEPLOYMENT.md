# Controlled HTTPS beta deployment

The approved beta is [https://unfound-beta.pages.dev](https://unfound-beta.pages.dev). It uses the existing Supabase development project `zlscqmpfmkfrfjwqifsb`. The campus boundary remains provisional and publishing remains disabled. See [Phase 6A verification](PHASE_6A_VERIFICATION.md) and the [field checklist](CAMPUS_FIELD_TESTING.md).

## Cloudflare Pages

Connect `BALAJI-RVK/UNFOUND` with `main` as the intended production branch. Use the React/Vite preset, repository root, `npm run build` and `dist`. The pinned Node version is in `.nvmrc`; set `NODE_VERSION=24.24.0` if needed. Set the following public build variables in the production environment.

| Variable | Value |
| --- | --- |
| `VITE_APP_MODE` | `live` |
| `VITE_SUPABASE_URL` | `https://zlscqmpfmkfrfjwqifsb.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The project's publishable or legacy anon key |

The optional `VITE_UNFOUND_CAMPUS_ID` defaults to the provisional KL record. Never put service-role keys, management tokens or database passwords in Vite variables. Build variables are embedded in the browser. The app and CSP pin the approved project.

Pages serves the SPA shell for deep links when no root `404.html` exists. `/sw.js` is served with no-cache and scoped to `/`. The worker precaches the canonical `/` response because Pages redirects `/index.html`. It caches public assets only, excludes API requests and offers updates for explicit activation. The response includes CSP, privacy headers and `X-Robots-Tag: noindex, nofollow, noarchive`. Noindex is a crawler request and provides no access control.

Verify the GitHub Cloudflare Pages check for the pushed SHA and independently verify the canonical hostname. Pages builds emit the public commit ID at `/release.json` using `CF_PAGES_COMMIT_SHA`. Run `node scripts/verify-beta-public.mjs <full-commit-sha>` to check it alongside the browser tests. A successful preview check alone does not establish that the production alias has updated. Preview URLs are not authorized CORS origins and must not be used for beta authentication. Disable unnecessary preview deployments in Pages settings if desired.

## Supabase configuration

The scoped Auth configuration lives in `ops/supabase-beta/supabase/config.toml`. Site URL is the beta origin. The exact beta callback is `/auth/callback`; the two existing localhost callbacks on port 5173 remain permitted. Public and anonymous signup are disabled. Manual invitations and recovery use `/auth/activate#token=…` and do not send email. The fragment is a bearer credential. Share it privately and never place it in logs or issue trackers.

Review changes before pushing the scoped configuration:

```powershell
$ref = 'zlscqmpfmkfrfjwqifsb'
npx supabase config diff --workdir ops/supabase-beta --remote=$ref
# Only after owner approval of the displayed changes
npx supabase config push --workdir ops/supabase-beta --remote=$ref --yes
```

The trusted Edge setting `UNFOUND_ALLOWED_ORIGINS` contains the exact beta origin and `http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:5174`, `http://127.0.0.1:5174`. Configured values replace defaults. No wildcard or preview origins are allowed. CORS is a browser restriction and never replaces authorization.

After approval, deploy only the named existing functions. Preserve JWT verification for `image-service`; `access-gateway` and `onboarding` perform their own authorization and accept unauthenticated requests.

```powershell
$ref = 'zlscqmpfmkfrfjwqifsb'
npx supabase secrets set 'UNFOUND_ALLOWED_ORIGINS=https://unfound-beta.pages.dev,http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174' --remote=$ref --yes
npx supabase functions deploy access-gateway onboarding --no-verify-jwt --use-api --remote=$ref --yes
npx supabase functions deploy image-service --use-api --remote=$ref --yes
npx supabase functions list --remote=$ref
```

Migration `20270102000300` isolates test campuses from other users' campus lists, prevents self-membership and requires test campuses to remain provisional with placement disabled. Trusted operators may provision fictional memberships for verification. The real KL record remains provisional. Do not approve its boundary or placement policy.

## Verification

```powershell
npm run lint
npm test
npm run build
npm run test:pwa
node scripts/verify-beta-public.mjs
./supabase/tests/verify_phase6a.ps1
```

The hosted wrapper retrieves keys into the process without printing them. It creates and removes only random fictional identities and a provisional test campus. The legacy Phase 5A.3 suite is blocked on this project because it requires approved fictional geography. Run that full claim suite only after adapting it to an independently isolated test environment. Check hosted CORS for both allowed and rejected origins, and confirm migration history, signup restrictions and the real campus policy after changes.

## Access and field gates

The site is publicly reachable. Guest proximity is a spoofable signal and noindex is not access control. Before inviting a controlled audience, the owner should approve and configure an identity-based gate such as Cloudflare Access, including its mobile/PWA implications. No additional gate or paid resource has been configured. Complete [campus field testing](CAMPUS_FIELD_TESTING.md) and obtain institutional approval before any real publishing.

## Rollback

Pause automatic deployments of the problematic revision and select a previous successful production deployment in Pages. Verify the canonical hostname, headers, deep links and a fresh and existing PWA client. Older shells can remain until users accept an update. Keep the exact-origin backend allowlist and disabled signup. If a previous frontend lacks noindex or security headers, keep the beta closed until a compatible rollback is available.

Do not reverse an applied database migration. Use a reviewed forward migration for database fixes. Restore prior Edge versions only after checking compatibility and authorization. If the beta must be shut down, remove its origin from the allowlist and restrict hosting access; CORS alone cannot stop direct API clients.

## References

- [Cloudflare Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/), [headers](https://developers.cloudflare.com/pages/configuration/headers/), [SPA serving](https://developers.cloudflare.com/pages/configuration/serving-pages/) and [rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/)
- [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) and [security checklist](https://supabase.com/docs/guides/security/production-checklist)
