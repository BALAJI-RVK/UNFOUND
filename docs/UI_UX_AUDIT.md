# UNFOUND product and UI/UX audit

## Scope and outcome

Phase 5A.1 evaluates the current application before any visual changes. UNFOUND is a campus-exclusive platform for hiding and discovering physical creative work. It has no AI-powered product features. Codex and Google Stitch are development tools.

The Gallery Discovery direction remains the target. The approved export calls its visual system Contemporary Swiss Cartography. The existing neutral palette, red search zones, blue location indicator, Space Grotesk headings and Inter body text provide continuity. The most important gaps concern discoverability, responsive navigation, feedback and the treatment of artwork across screens.

No Critical issue was confirmed in the inspected flows. Several High issues should be resolved before a student pilot. This is a usability review, not a security audit or a WCAG certification. No application code or backend configuration was changed.

## Evidence and method

- Read the repository instructions, relevant design, testing and geospatial skills, design system, Phase 4C notes and frontend implementation. Compared the running screens with the locally preserved Stitch screenshots and reference HTML. The export is excluded from Git and is not reproduced here.
- Ran the application on loopback in demo mode. Used Playwright MCP to inspect and capture Explore, and Playwright Chromium to exercise screens and collect the [audit screenshots](screenshots/audit/). Captures cover 390 × 844, 768 × 1024 and 1,440 × 900. The same 15 screen states were also checked at 360 × 800. An additional [360 px map capture](screenshots/audit/01-explore-map-360.png) and [MCP capture](screenshots/audit/explore-mobile-mcp.png) are included.
- The 15 states include both location modes and the review step. The numbered filenames correspond to the screen table below. Screenshots show fictional demo data and provisional map zones. Discovery-code areas in the claim and publication captures are deliberately masked. The mask is a screenshot redaction.
- The live sign-in screen was also inspected with a placeholder public key and all non-loopback requests blocked. The [live auth capture](screenshots/audit/17-live-auth-390.png) shows the invitation-only form. Recovery navigation was checked without requesting an email. Authenticated hosted screens were represented by the demo equivalents. No hosted accounts, data or security settings were changed.
- Automated browser checks exercised map panning and marker selection, zoom controls, list search and filtering, empty results, report submission, invalid and valid claims, archive navigation, required creation fields, indoor publication and the resulting list entry. Claim and publication journeys passed at all four widths. No page errors or document-level horizontal overflow were observed in those screen checks. This does not rule out clipping inside containers.
- Tested denied permission, timeout and a 500 m reported accuracy using browser stubs. The drawer handle did not move on a simulated drag. Closing and reopening the drawer worked. A filter dialog opened with the keyboard, closed with Escape and returned focus to its trigger. Reduced motion was enabled for most automated captures; the MCP image provides an additional normal-motion view.
- Deliberately blocked artwork requests and delayed the map module to inspect failure and loading behavior. See [broken images](screenshots/audit/16-image-failure-390.png), [empty search](screenshots/audit/19-empty-search-390.png), [report dialog](screenshots/audit/20-report-dialog-390.png), [invalid claim](screenshots/audit/21-claim-error-390.png) and [map loading](screenshots/audit/22-map-loading-390.png).

Screen captures are viewport images, so scrollable content may continue below the frame. Tests used desktop Chromium emulation. Physical phones, screen readers, browser zoom, Safari, real GPS, slow cellular connections and authenticated live failure states remain unverified.

## Severity

| Severity | Meaning |
|---|---|
| Critical | Confirmed inability to complete a core task or an immediate serious safety or accessibility failure. None confirmed in this review. |
| High | A significant obstacle to a core task, navigation or informed placement. Address before pilot. |
| Medium | A recurring usability or presentation problem with a usable path around it. |
| Low | Local polish or consistency improvement with limited task impact. |

## Screen-by-screen findings

Each row links to the mobile capture. Corresponding `-768.png` and `-1440.png` files show the tablet and desktop layouts. Reference comparisons describe the approved export and the current implementation.

| Screen and evidence | Severity | Assessment and recommended direction |
|---|---|---|
| [Authentication](screenshots/audit/14-authentication-390.png) | Medium | Demo account selection is clearly labelled, but the demo and live forms differ substantially from the Stitch tabs and supporting privacy note. Live invitation-only access is appropriate. Give the live form a clear recovery and invitation explanation, and keep demo controls visibly separate. The desktop form sits in a wide empty canvas. |
| [Explore map](screenshots/audit/01-explore-map-390.png) | High | The reference shows a compact selected-zone panel. The current mobile panel hides the explicit details button and relies on a linked image or title without a clear link cue. The handle suggests dragging but did not move. Map labels take space over the map and some zones sit at its edges. Add a visible details action and define the sheet interaction. |
| [Explore list](screenshots/audit/02-explore-list-390.png) | High | The approved list has compact image-led rows. Here search and sort compete for width, chips wrap, and repeated bordered rows make the list dense. The map/list switch is hidden at 900–1,099 px, although it is visible at 1,440 px. Keep the switch available at every breakpoint and simplify the filter hierarchy. |
| [Treasure details](screenshots/audit/03-treasure-details-390.png) | Medium | The large photograph and clue sequence follow the reference, but the 20 px title competes with the screen header and section headings. Three fact columns squeeze long building names. The report flag has no visible text. Give the artwork and title clearer hierarchy and provide a labelled report affordance. |
| [Claim](screenshots/audit/04-claim-390.png) | Medium | The Stitch error state associates the code error with the field and uses a distinct optional-photo area. The current demo reveals a sample code for testing, and the error appears below the photo picker. Put validation next to the field and distinguish optional proof. Live codes must remain private. |
| [Discovery success](screenshots/audit/05-discovery-success-390.png) | Medium | The reference leads with the archived artwork and a primary archive action. The current screen repeats the image in a preview row and presents two competing primary-looking actions at opposite ends. Lead with View in Archive and demote the return action. |
| [Archive](screenshots/audit/06-archive-390.png) | High | The reference uses artwork-led entries with context. The current single-column stream has sparse metadata and oversized images on desktop. It reads as a feed even on a wide display. Define an editorial gallery layout with readable captions, stable image ratios and a clear personal filter. |
| [Hide treasure](screenshots/audit/07-hide-390.png) | Medium | The reference shows the selected photo and a concise first step. The current sample-artwork control and Add clue button extend the form, while the action stays sticky. At desktop width the narrow form leaves broad margins. Group required fields and optional settings, and verify scroll clearance with a keyboard open. |
| [Outdoor location](screenshots/audit/08-location-outdoor-390.png) | High | The reference foregrounds the public zone and privacy distinction. The current map, GPS label, radius slider and cardinal controls require interpretation. The provisional label does not fully explain fictional demo zones. Clarify public search area, device uncertainty and private placement in text. Preserve the map and boundary checks. |
| [Indoor location](screenshots/audit/09-location-indoor-390.png) | Medium | Building and floor fields work, with a helpful GPS limitation. The optional room field and sparse page leave the permitted-area rule easy to miss. Place the rule near the fields and use consistent mode selection states. |
| [Review and publish](screenshots/audit/10-review-390.png) | High | The reference gives safe placement a distinct confirmation treatment. The current review shows title, story and location but omits clues, expiry, difficulty and anonymity from the summary. The safety checkbox has little context. Show a complete review with edit links and explicit safe-placement guidance. |
| [Publication confirmation](screenshots/audit/11-publish-confirmation-390.png) | Medium | The code is prominent and copyable, but the reference gives the physical-code instruction more context. The current confirmation offers competing return and management actions. Prioritize recording the code and make the next step clear. |
| [Profile](screenshots/audit/12-profile-390.png) | Medium | The reference groups account, verification and settings. The current demo profile places settings, account switching and reset together. Demo-only controls compete with personal management. Separate account settings from demo utilities and keep membership status clear. |
| [My Treasures](screenshots/audit/13-my-treasures-390.png) | Medium | Status filters work but wrap on mobile, and small repeated outlined cards contain several actions. The reference emphasizes listing status and a smaller action set. Group secondary actions and make destructive changes visibly distinct. |
| [Moderation](screenshots/audit/15-moderation-390.png) | High | The reference makes the reason and item easy to scan. The current queue repeats nested card outlines and places immediate Remove listing actions beside Dismiss. Add clear consequence and confirmation for removal, and provide context for the decision. Verify this in the live role-specific view. |

## Additional findings

| Severity | Finding | Direction |
|---|---|---|
| Medium | The list shows the same brass photograph for two differently titled entries in the demo. The images make the entries hard to distinguish. | Use distinct representative images where available and preserve the title as the primary identifier. |
| Medium | Source review found that the shared error boundary refers to resetting demo data. That message may be misleading in live mode. The live crash state was not reproduced. | Verify the live fallback and give it a mode-appropriate recovery message. |
| Low | Repeated bordered panels and equal-weight buttons are common generic interface patterns. Their repetition reduces the distinct editorial rhythm visible in the Stitch references. | Use fewer containers and reserve the strongest action treatment for the next task. Review layout changes with Stitch. |
| Low | Small metadata labels and the default map control styling create uneven visual weight alongside the app’s Lucide icons. | Check control sizing and icon alignment against the existing tokens without changing map attribution or behavior. |

## Interaction and accessibility assessment

| Area | Finding |
|---|---|
| Map and location | Pan, marker selection and zoom controls worked in Chromium. Selecting a zone recenters the map. Red zones and blue uncertainty are visually distinct, but their meaning relies on small labels and color. Indoor treasures require the list. Denied, timed-out and poor-accuracy paths displayed messages. The map remains MapLibre. |
| Drawer and navigation | The mobile handle did not respond to dragging. The details CTA is hidden below 900 px. The black Hide tile reads as selected even when Explore or Archive has the active red indicator. At 900–1,099 px the map/list control disappears. Filter → View results still offers a route to the list. |
| Loading and images | The delayed map module displayed a text fallback. The screenshot of blocked artwork requests showed five broken-image placeholders in the list. An artwork fallback and stable image dimensions should preserve context. Live skeleton timing and network retry behavior were not verified. |
| Forms and feedback | Required creation fields and invalid claim handling prevented progression. Publication and discovery success were visible. Claim error placement is distant from the input. Check failed uploads, long text, interrupted publication and removal confirmation in a later live review. |
| Keyboard and focus | The filter dialog supported Enter and Escape and restored focus. Focus styling is defined in CSS. Map marker buttons have accessible names. Full keyboard-only traversal, focus order after navigation, screen reader announcements and map manipulation remain unverified. |
| Touch and contrast | The desktop Chromium DOM scan found visible controls below the design system’s 44 px target, including the 40 px Filter button and 42 px map close button. The scan also counts text links and nested controls, so it is a review aid. Token contrast on the surface is approximately 5.07:1 for muted text, 5.02:1 for accent and 4.62:1 for GPS blue. The outline is approximately 1.32:1 against the surface, so it should not be the only control boundary or focus cue. Map-overlay contrast needs separate testing. |
| Motion | Reduced-motion CSS and map easing checks are present. The browser reported reduced motion and the keyboard dialog worked in that mode. Real-device gestures and normal-motion comfort need testing. Avoid adding decorative animation. |

## Visual direction

The current interface retains the approved colors and map vocabulary. Repeated outlined panels, compact metadata, uniform 20 px headings and identical button weights flatten the hierarchy. The result can feel like a generic form template, particularly on wide screens. The artwork photographs provide a stronger identity when allowed space and context. The screenshots support that assessment most clearly in the archive, success and management views.

Conceptual references informed the recommendations without copying their interfaces. [Are.na](https://www.are.na/about) informs the emphasis on creative collections, [AllTrails](https://support.alltrails.com/hc/en-us/articles/37200401098516-Getting-started-on-AllTrails) informs map-first exploration, [Apple Maps](https://support.apple.com/en-euro/guide/iphone/iph8c9c2528b/ios) informs predictable map and sheet interactions, and [Aesop](https://www.aesop.com/philosophy-on-design.html) informs restraint and editorial hierarchy. The UNFOUND palette, typography and original identity remain the basis for any approved refinement.

See [the refinement plan](DESIGN_REFINEMENT_PLAN.md) for proposed tokens, component work, effort and approval gates.
