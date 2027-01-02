# Campus field-testing checklist

## Before the visit

- Obtain university permission for testing, safe public areas and participant consent. Identify an on-site contact and a way to stop or remove an unsafe placement.
- Keep the KL boundary provisional. Do not publish real treasures or approve a boundary during this exercise. Use the standalone `prototypes/gps-test/` lab for measurements and an approved fictional test campus for transactional tests.
- Record device model, OS, browser, network, environment, test time and sample duration. Use at least two different phones where possible. Export anonymized summaries without coordinates. Use a surveyed reference only if one is available and authorized.
- Use HTTPS or the lab's documented Android localhost method. Check location permission and browser battery settings without changing system security settings.

## Location and map measurements

| Scenario | Check |
| --- | --- |
| Open ground | Collect 15, 30 and 60 second runs while standing still. Record time to first fix, reported accuracy and observed drift separately. |
| Garden | Repeat near vegetation. Compare median and worst reported accuracy with open ground. |
| Near buildings | Repeat near different walls and entrances. Note multipath, jumps and uncertainty warnings. |
| Indoor classroom | Record availability and drift. Verify building and floor clues remain usable without room-level GPS. |
| Walking between buildings | Check the foreground location indicator, transitions and pause on background or navigation. Avoid retaining a movement trail. |
| Campus edge | With an authorized surveyed edge, test clearly inside, outside and overlapping uncertainty. Compare server eligibility with the surveyed boundary. Record uncertain outcomes. |
| Map coverage | Check labels, roads, missing structures and both 2D and 2.5D against observations. Flag missing or incorrect features without inventing heights. |

## Two-device and device experience

- In an approved test environment, use a creator device and an explorer device. Publish an indoor and an outdoor fictional treasure, record the code privately, read clues and claim once. Check invalid, expired, duplicate and concurrent claims and creator confirmation.
- Test report submission, administrator review, suspension and an existing session. Confirm denied operations never show success. Clean up only fictional fixtures.
- Test location denied, unavailable, inaccurate and revoked. Verify manual map browsing remains useful and eligibility stays blocked when uncertain.
- Install the PWA on Android and iOS where supported. Test launch, refresh, deep links, offline shell, reconnect and update acceptance. Check slow networks and an interrupted photo upload.
- Record battery use over a consistent foreground/background interval, network transfer and subjective pan/zoom responsiveness. Compare device and browser results with the software-rendered benchmarks.

## Acceptance and approval

Record pass, fail or inconclusive for every item. Review outliers, especially false inside decisions near edges and indoor uncertainty. Choose search radii and eligibility thresholds from measured results. Obtain institutional approval of the boundary, permitted outdoor areas, building/floor data, safety rules, moderation and retention before enabling real campus publishing. Keep raw location data private and delete test records according to the approved retention plan.
