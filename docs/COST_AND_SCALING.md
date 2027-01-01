# Cost and scaling

## Verified limits

The [Supabase pricing page](https://supabase.com/pricing) listed Free at $0 per month with 500 MB database storage, 1 GB file storage, 5 GB egress, 5 GB cached egress and 50,000 monthly active users at review on 2027-01-01. Free projects can pause after one week of inactivity. These are provider limits, not a guarantee of zero cost. Recheck before deployment. Database, storage and transfer quotas are separate.

Cloudflare Pages serves static assets within its [documented limits](https://developers.cloudflare.com/pages/platform/limits/). Builds, functions and other services have separate limits. Review authentication email delivery and SMTP requirements before pilot. Map tiles and image delivery can dominate transfer. No paid services are approved.

## Image policy

Treasure and discovery photos each have a maximum of 150 KB. Avatars have a maximum of 30 KB. Thumbnails target 25 KB. Maximum dimension is 1280 pixels. Accept images only, strip metadata and validate decoded content on the server. Use decimal KB for enforcement and document exact byte limits in implementation.

Proposed cleanup removes abandoned quarantine files after 24 hours. Retain approved images while their records are needed. After deletion or expiry, remove unneeded assets within 30 days unless a documented moderation hold applies. Confirm retention with the university. Start with 10 upload attempts per user per hour and a daily byte quota, then tune from pilot data. Limit concurrent active treasures to three.

## Planning estimates

Assumptions, not measured usage

- 0.3 new treasures per user per month and three months retained.
- Each treasure has one 150 KB image, one 25 KB thumbnail and one 150 KB proof photo. One 30 KB avatar per user.
- Each user loads 20 thumbnails and two full images per day for 30 days. No cache savings assumed.
- Image storage per user is 0.9 × 325 KB + 30 KB = 322.5 KB. Image transfer per user per month is 600 × 25 KB + 60 × 150 KB = 24 MB.

| Users | Image storage | Monthly image transfer |
|---:|---:|---:|
| 100 | 32.25 MB | 2.4 GB |
| 500 | 161.25 MB | 12 GB |
| 1,000 | 322.5 MB | 24 GB |
| 5,000 | 1,612.5 MB | 120 GB |

These estimates exclude map tiles, avatars in transit, retries, metadata, database indexes, backups and application assets. Cached and uncached transfer accounting depends on delivery and provider rules. At 500 users the assumed transfer already exceeds either individual 5 GB allowance. At 5,000 users storage exceeds 1 GB. Measure actual usage and set alerts before inviting more users.

## Scaling path

Start with private Supabase Storage and short lived authorized delivery. Monitor bytes, request counts and cache hit rate. Use thumbnails in lists and load full images on demand. Cloudflare R2 is a future alternative if measured egress costs justify extra authorization, lifecycle and migration work. Check [R2 pricing](https://developers.cloudflare.com/r2/pricing/) and operations charges before deciding. Map archives need separate capacity planning. Freeze uploads or cap invitations before quotas are exhausted. Upgrade or change providers only with approval.
