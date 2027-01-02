# Controlled HTTPS beta deployment

This is a preparation runbook. No Pages project, public deployment, paid resource or campus approval was created in Phase 5C. Obtain the owner approvals in [Release readiness](RELEASE_READINESS.md) before following the deployment steps.

## Build and environment

Use the repository root, `npm ci`, `npm run build` and output directory `dist`. The `.nvmrc` pins Node 24.24.0 LTS. Set `NODE_VERSION=24.24.0` if the hosting environment does not read that file. Node 23 used in the initial local review is end-of-life. Set the following **public** build variables in the Pages production environment.

| Variable | Value |
| --- | --- |
| `VITE_APP_MODE` | `live` |
| `VITE_SUPABASE_URL` | HTTPS URL of the owner-approved Supabase project |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | That project's publishable key or legacy anon key |
| `VITE_UNFOUND_CAMPUS_ID` | Optional public campus UUID. Defaults to the provisional KL record |

The client and CSP currently pin the designated development project. An alternative project requires an approved change to the client allowlist, CSP and database provisioning. Never put a secret/service-role key, database password or management token in a `VITE_` variable. Vite embeds these values in the browser build. `npm run check:release-secrets` checks tracked files and available build outputs for common privileged credential patterns. It cannot prove the absence of all secrets.

`public/_headers` is copied to the build. It restricts scripts, connections, images and workers, denies framing and sets privacy headers. Inline styles are permitted for React and MapLibre positioning. The CSP permits the pinned Supabase origin and local assets. Verify the deployed response headers and browser console after any origin or asset change. The application and service worker require HTTPS outside localhost.

Pages serves `index.html` for unmatched SPA routes when no root `404.html` exists. Check direct navigation and refresh for `/explore`, `/auth`, `/auth/activate` and `/treasures/<id>`. The service worker is rooted at `/sw.js`, scoped to `/`, and served with no-cache. It caches only the public allowlist and waits for user acceptance before activating updates. See [PWA and maintenance](PWA_AND_MAINTENANCE.md).

## Backend preparation after approval

1. Confirm the target project, its migration history and its environment designation. Keep public and anonymous signup disabled. Keep the real campus boundary and placement policy unapproved.
2. Set the Edge Function environment variable `UNFOUND_ALLOWED_ORIGINS` to the exact approved HTTPS origin, with no path, trailing slash or wildcard. A comma-separated list is supported. If unset, the source uses the existing localhost defaults. Configured values replace those defaults. Configure a separate approved staging origin only if needed.
3. Deploy the reviewed source versions of the **existing** functions to the approved project after authorization. Preserve `verify_jwt=false` for `access-gateway` and `onboarding`, which perform their own authorization and accept registration-free requests. Preserve `verify_jwt=true` for `image-service`, which additionally verifies the user. The current hosted functions have not received the Phase 5C CORS change.
4. Set the Supabase Auth Site URL to the approved HTTPS origin and allow only the exact `/auth/callback` URL if the legacy callback is needed. Manual activation uses `/auth/activate#token=…` and does not send email. Preserve disabled signup and anonymous sign-in. Verify the callback and invitation flows without exposing tokens.

Example operator commands below are **future actions requiring approval**. Confirm the target before running them. Replace the origin with the approved value.

```powershell
$origin = Read-Host 'Approved HTTPS origin'
$ref = 'zlscqmpfmkfrfjwqifsb'
npx supabase secrets set "UNFOUND_ALLOWED_ORIGINS=$origin" --remote=$ref
npx supabase functions deploy access-gateway --no-verify-jwt --use-api --remote=$ref
npx supabase functions deploy onboarding --no-verify-jwt --use-api --remote=$ref
npx supabase functions deploy image-service --use-api --remote=$ref
npx supabase functions list --remote=$ref
```

Review `verify_jwt` in the function inventory and run the hosted security suite after the approved updates. Validate CORS in a browser from the exact approved origin, including preflights, and confirm an unrelated origin is rejected. An origin allowlist is a browser control and never replaces server authorization.

## Git integration and verification

After owner approval, connect `BALAJI-RVK/UNFOUND` in Cloudflare Pages Git integration, select `main`, and enter the build settings above. Connecting a repository can start a deployment, so do this only at the approved release gate. Disable automatic preview deployments or restrict them to explicitly approved branches and origins. Avoid automatic production deployment of unreviewed changes. Restrict beta access using the owner-approved method and test it before inviting anyone.

Verify HTTPS, headers, deep links, map switching, location permission, guest denial outside the approved test boundary, creator sign-in and administrator controls. Use a separately approved fictional test campus for publishing and claims. Verify real campus publishing remains blocked. Check logs for error counts without collecting tokens, codes, precise locations or personal details. Run maintenance from a trusted operator environment.

## Rollback

Record the deployed commit, configuration and compatible backend function versions. In Pages, select a previous successful production deployment and roll back. Preview deployments are not rollback targets. Disable automatic deployment of the problematic commit while investigating. An installed PWA may retain its previous shell until the user accepts an update or reconnects. Verify both fresh and existing clients after rollback. Database migrations and Edge Function versions require their own reviewed recovery plan. Never reverse a migration or change Auth settings without reviewing data compatibility.

## Official references

- [Cloudflare Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/)
- [Build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/) and [SPA serving](https://developers.cloudflare.com/pages/configuration/serving-pages/)
- [Pages headers](https://developers.cloudflare.com/pages/configuration/headers/) and [rollbacks](https://developers.cloudflare.com/pages/configuration/rollbacks/)
- [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) and [production security checklist](https://supabase.com/docs/guides/security/production-checklist)
- [Node.js release support](https://nodejs.org/en/about/previous-releases) and [Pages build image](https://developers.cloudflare.com/pages/configuration/build-image/)
