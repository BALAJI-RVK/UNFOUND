# PWA and maintenance

## Installation and updates

The production build includes a standalone web manifest, original 192 px and 512 px icons and a maskable icon. Serve over HTTPS or localhost. In a compatible Android browser, use **Install UNFOUND** in Profile when the browser offers installation, or the browser's install menu. On iOS, use Safari's Share → Add to Home Screen. Installation availability depends on the browser and its policies. Chromium automation checks the manifest and service worker; physical-device installation remains unverified.

The service worker caches a build-time allowlist of public assets and the permitted local map extract. It does not cache API responses, authorization headers, query strings, invitation tokens, guest credentials, protected images or cross-origin responses. Navigation falls back to the saved application shell when offline. Important mutations require a network connection. An available update is offered explicitly so the user can finish their current task before reloading. Browser storage can be evicted at any time. The initial offline shell requires one successful online installation.

Browsers that expose the Network Information API show a slow-connection notice for 2G and slow-2G connections. Other browsers still receive online and offline status. Browser network indicators can be inaccurate, so live operations also handle failed requests.

Run `npm run test:pwa` to build and test the offline shell and cache exclusions in Chromium. Use `npm run build` to generate the production assets. No public deployment is configured by this phase.

## Operator maintenance

Run maintenance periodically from a trusted operator environment. No scheduler or additional infrastructure is provisioned. Review the retention rules before execution. The first command only describes the operation.

```powershell
node scripts/maintain.mjs
# Set SUPABASE_SECRET_KEY securely in the trusted process environment first.
node scripts/maintain.mjs --execute
```

Never put the secret in source control, browser environment variables, shell history or logs. Remove it from the process environment after use. The script targets the approved development project. The operator must verify the target before running it. Execution calls service-role-only pruning functions and the existing storage cleanup procedure. Failures stop the run and can be retried. Image cleanup removes only candidates identified by the database and records completion after storage deletion.

Guest cleanup removes expired sessions and old rate windows while retaining valid discovery history. Onboarding cleanup removes rejected requests after 30 days, pending requests after 90 days, and linked approved requests after 90 days. Abandoned unlinked approved requests are eligible after 30 days. Manual invitations in issued, revoked or failed states are eligible after 30 days past expiry or creation, provided no creator attestation references them. Onboarding audit records are retained for 180 days. Reserved image uploads become cleanup candidates after 15 minutes and unreferenced ready uploads after 24 hours, subject to the database checks. Active treasure and discovery image references are preserved. Review the SQL migrations for exact eligibility conditions.
