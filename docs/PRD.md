# UNFOUND product requirements

## Permanent product principles

Keep the student experience extremely simple and the backend secure. Don't make students deal with complexities that our system should handle.

We can improve the map throughout the project's lifetime. We shouldn't let an incomplete building directory prevent us from delivering a working product.

Ship reliable workflows first. Keep the interface focused, minimize friction, stay within sustainable free infrastructure and use real student feedback to decide what to improve.

## Revised access model

Explorers browse and claim without registration using short-lived campus proximity authorization. Only approved creators need permanent accounts. Administrators manually verify identity before invitation redemption. GPS does not establish student identity. See [Phase 5A.3](PHASE_5A3_ACCESS.md).

## Purpose and scope

UNFOUND helps campus visitors discover physical creative works in approved KL University areas. Approved creators hide and share artwork, letters, books and handmade objects. Search zones, riddles and clues lead to a secret code placed with the physical item. Google Stitch guides the original visual identity.

The MVP serves one campus with a configurable boundary. Chat, payments, augmented reality, native apps and advanced gamification are excluded. UNFOUND has no AI-powered product features. Codex and Google Stitch are development tools. All placements must be safe and publicly accessible within permitted areas. No private, restricted, hazardous or disruptive locations.

## Users and acceptance criteria

| Story | Acceptance criteria |
|---|---|
| As an explorer, I want registration-free access | A temporary capability and short-lived campus proximity authorization allow browsing and code-based claims. GPS does not verify student identity. |
| As a creator, I want approved access | An administrator manually verifies identity and grants creator membership after secure invitation redemption. Email ownership is not inferred from administrative approval. Suspended and expired creators are denied. |
| As a student, I want to explore | A responsive map and accessible list show active treasures in public search areas. Category filters agree in both views. Loading, empty and error states are usable. |
| As a hunter, I want clues | Detail shows title, description, category, difficulty, clues and outdoor zone or building and floor. Private hiding coordinates never appear in public responses. |
| As a creator, I want to place a treasure | Choose one private outdoor pin and radius or enter an indoor building and floor with optional public hints. Directory matches are optional. Unmapped items appear in the list. Require safe placement, campus authorization and at most three active treasures. |
| As a creator, I want anonymity | A public anonymous label hides creator identity from other students. The server retains ownership for moderation and claims. |
| As a finder, I want to claim a find | A valid secret code creates one claim atomically. Invalid or repeated attempts do not reveal the code or create duplicate claims. Optional photo proof and creator confirmation are supported. |
| As a student, I want history | Only the owner can see personal discovery and creation history with current status. |
| As a creator, I want to manage a placement | Active treasures can become missing or expired. Claimed treasures cannot be claimed again. Pending confirmation is shown separately from the treasure state. |
| As a student, I want to report a problem | A report records a reason and optional details without exposing private information. Moderators can review and remove unsafe content and suspend access. |
| As a mobile user, I want an installable experience | Supported browsers can install the PWA over HTTPS. Core navigation works without location permission. Offline state is clear and claims require connectivity. |

## Rules and flows

Creation requires a safety acknowledgement, title, description, category, difficulty, clues, location and a generated secret code placed with the object. Limit text lengths and allowed categories through a shared contract. Optional photos and avatars follow the limits in COST_AND_SCALING.md. Show the code once to the creator and instruct them to keep it private.

Treasure states are active, claimed, missing and expired. A valid code creates a pending claim when creator confirmation is required, otherwise a confirmed claim. Reserve the treasure while pending to prevent races. Creator approval marks it claimed. Rejection or timeout releases the reservation if still eligible. Confirmed claims are final except audited moderator corrections. Define pending timeout and expiry policy before implementation.

Reports enter a moderation queue with reason, status and timestamps. Moderators may hide content, mark missing or suspend accounts with an audit reason. Provide an appeal contact through the university. Do not show reporter identity publicly.

## Quality and launch gates

Meet WCAG 2.2 AA targets for core flows, keyboard access and reduced motion. Test narrow screens, slow networks, permission denial and low accuracy. Target usable list content within 2.5 seconds on a representative midrange mobile device over a throttled connection, subject to measurement. Test authorization across users and campuses, claim races and upload validation. Obtain campus permission, approved geometry and Stitch design approval before launch or application implementation as appropriate.
