# Phase 6B · Mobile refinement

The Explore install suggestion uses the existing PWA prompt when available and
offers platform instructions otherwise. Dismissal is stored locally. Installed
standalone sessions hide the controls. Installation remains subject to browser
support and eligibility.

Profile now groups account, activity, preferences and administrator actions.
The avatar itself opens the image picker. The map location button centers on a
fix or requests location. Location preference lives in settings; watches stop
when leaving exploration or hiding the page. GPS remains a proximity signal.

## Upload investigation

On the hosted authentication route, fetching a locally generated data URL
reproduced a browser `connect-src` CSP violation and `TypeError: Failed to
fetch`. The upload conversion now decodes the local preview directly into a
Blob. No CSP relaxation is required. Requests still use the trusted image
service, authorized headers, a 60-second timeout and at most three attempts for
transient failures, including HTTP 503. This reproduces a client-side failure;
it does not establish that every historical failure had the same cause.

The shared processor checks JPEG, PNG and WebP dimensions before decoding,
limits originals to 40 MB and 64 megapixels, respects image orientation,
preserves aspect ratio, and iteratively reduces quality and dimensions.
WebP is preferred with JPEG fallback. Output limits are 30,000 bytes for
avatars and 150,000 bytes for treasure and discovery images. The trusted
processor independently validates and strips metadata. Original files never
leave the device.

Chromium synthetic high-detail image measurements produced the following WebP
outputs. Real camera photographs vary in compressibility.

| Input | Limit | Output |
| --- | --- | --- |
| 4000 × 3000 JPEG | 30,000 bytes | 29,262 bytes, 405 × 304 |
| 3000 × 4000 PNG | 150,000 bytes | 120,892 bytes, 960 × 1280 |
| 1920 × 1080 WebP | 150,000 bytes | 134,880 bytes, 960 × 540 |

A separate JPEG EXIF orientation test confirmed the preview rotation.

New categories are Letters, Stories, Art and Objects. Anonymous is a separate
attribution filter. Historical categories remain stored unchanged. Read models
map Ceramic, Print and Sculpture to Art, Metalwork to Objects and Books to
Stories. New or changed categories must use the current set.

## Visual evidence

The following screenshots use fictional demo accounts and content.

| View | Before | After |
| --- | --- | --- |
| Mobile profile | [Before](screenshots/phase6b/profile-mobile-before.png) | [After](screenshots/phase6b/profile-mobile-after.png) |
| Mobile Explore | [Before](screenshots/phase6b/explore-mobile-before.png) | [After](screenshots/phase6b/explore-mobile-after.png) |
| Desktop profile | | [After](screenshots/phase6b/profile-desktop-after.png) |

Browser permission behavior and installation still require physical-device
confirmation. The synthetic image tests exercise large landscape and portrait
inputs and WebP, PNG and JPEG decoding.

Verification included TypeScript, production build, ESLint, unit and geographic
tests, targeted Playwright mobile and map tests, and an authenticated browser
upload under a restrictive connection policy against the approved development
image service. The hosted test used an isolated fictional account and provisional
fixture and removed its records and images. The category migration was applied
to the approved development project after a dry run.
