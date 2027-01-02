# Phase 7A · Location and discovery acceptance

Tested [the beta](https://unfound-beta.pages.dev/) with frontend d78c446 and database migration 20270102001800 (69670d6). KL University remains provisional with placement policy disabled. No Edge Function, signup, guest access, map dataset or institutional policy changes.

## Findings and workflow

| Before and cause | Current behavior |
| --- | --- |
| A typed location depended on approved directory IDs. An approved name could still lack coordinates. | Choose a suggested name or enter one, select Ground through Floor 12 or Other and enter a level. Add an optional public landmark and description. Confirm, review, attest safe placement and publish on an authorized campus. |
| A missing marker left explorers uncertain where to look. | List shows the building, level, first clue and missing map position. Details explain how to continue. Admins can improve the directory separately. No synthetic real-world point is generated. |
| A disabled outdoor action could reflect geography, pending validation, membership or policy. Slow requests risked feedback for a previous selection. | Tap one pin or use location, adjust the immediate radius preview, wait for validation, confirm, review and publish. Editing the pin or radius invalidates confirmation. A late success cannot override a newer rejection. Exact hiding points stay private. |
| A campus policy block could be mistaken for a building review or GPS failure. | The form identifies real campus or owner lab. A restricted creator can preview and save an indoor draft on the device. Changing the directory cannot unlock campus publishing. |

The [product principles](PRD.md) separate a usable text location from map completeness. The migration retains existing references, approvals and history. Server checks still require authorized membership, campus policy and safe placement. Unverified names can be recorded without exposing positions. Similar labels can produce separate directory entries. Review names and independently verify geometry using the [mapping guide](CAMPUS_MAPPING_PLAN.md).

## Mobile review

Fictional lab captures from the browser regression harness, 390 × 850. The outdoor view is scrolled to the radius and action. Check the reason beside the sticky action before tapping. Native suggestion menus and virtual keyboards vary by device.

![Indoor text entry and floor choice](screenshots/phase7a/indoor.png)
![Outdoor preview and confirmation](screenshots/phase7a/outdoor.png)

## Verification

- TypeScript, production build, ESLint and release secret scan passed. Vite warned about chunks over 500 kB. npm audit reported zero known vulnerabilities. The overlay validator accepted the empty verified layer.
- 35 unit and 5 geospatial checks, 3 image checks and 4 PWA checks passed. Playwright passed 34 browser cases plus a separate delayed-preview regression. Responsive coverage included 360, 390, 768 and 1440 px. These are browser viewports.
- Hosted SQL rollback suites passed for 4A, 4B, 4C, 6A rate limiting, 6B3, 6C, 6D, 6E, 6E lab invitation, location simplification and 7A. An isolated authorized non-lab fixture tested unverified text, safety, retry and directory mapping. The approved migration passed rollback rehearsal and the subsequent CLI dry run found nothing pending.
- **Real account, real campus mode.** On the canonical beta, a fresh mobile browser signed in, reopened Archive, loaded Hide, adjusted the radius to 55 m and entered an indoor name and Floor 12. Draft saving was offered and confirmation stayed disabled with the policy reason. No real draft was saved or real treasure submitted. The isolated session was revoked with HTTP 204.
- **Hosted owner lab.** Run supabase/tests/verify_phase6e.ps1 with authorized development CLI access. Separate creator and finder accounts used the deployed UI and actual backend. A third identity raced a claim. The creator tapped the map, exercised simulated GPS and test location, adjusted to 45 m and published outdoors, in a typed unmapped annex with custom level, and in a mapped building. Two generated PNGs exercised the compression, preview and upload path. The attachment heading, eight-character codes and clipboard success feedback appeared. No physical attachment was tested.
- Map and list visibility passed. The finder opened details from List, saw clues and the missing-position notice where applicable, tried an incorrect code then claimed correctly. Immediate and pending archive entries appeared. Finder self-confirmation was denied. Creator confirmation updated history and server status. Repeat submissions failed and exactly one concurrent claim succeeded. Cleanup removed run-specific records and photos. Independent counts showed zero matching temporary accounts and annexes. Historical approvals retained matching directory records.
- Hosted public checks passed at 390 and 1440 px for access gating, default 2D and optional 2.5D, simulated outside-campus denial, deep links, manifest and offline shell. Permission denial was handled. No browser errors were observed in that run.

## Physical acceptance still required

1. Close stale tabs, reopen the beta in Android Chrome and the installed app. Check scrolling, keyboard clearance, selector touch targets and sticky actions at normal and large text sizes.
2. In real campus mode check the restriction and restore a harmless indoor draft. Test GPS denial and a genuine outdoor fix where permitted. Do not publish.
3. Switch explicitly to the owner lab. Use fictional data and a non-sensitive camera photo. Test a pin change during validation, upload progress, a custom floor and list-only discovery. Check the code on the clipboard.
4. On a second authorized phone try a wrong code, then the correct one. Confirm as creator, refresh Archive and retry. Remove only the new lab records.

Physical GPS accuracy, Android keyboard and clipboard behavior, installed-app updates and institutional permission remain unverified. Simulated proximity does not establish campus eligibility in the field.

## Rollback

Revert d78c446 in a reviewed commit, run the same checks, push main and compare the canonical /release.json commit with GitHub. The earlier UI may restore review prompts. For a database defect pause affected publication and prepare a forward corrective migration against the current schema. Rehearse it with rollback tests, obtain approval and retain text-only rows, historical approvals and owner data. Never reset the hosted database or change the real campus policy to troubleshoot.
