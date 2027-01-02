# Gallery Discovery refinement plan

## Goal and boundaries

Make exploration feel map-first and artwork-led while preserving UNFOUND’s approved palette, typography and original identity. Use the [audit](UI_UX_AUDIT.md) as the baseline. Keep MapLibre, the existing backend and the campus approval gate intact. UNFOUND has no AI-powered product features. Codex and Google Stitch are development tools.

This is a proposal for approval. No screen, token, functional behavior or infrastructure changes are included in Phase 5A.1.

## Priorities and estimated effort

Estimates are engineering person-days for one developer, including focused tests. Design review and device testing can change the range.

| Order | Work | Severity | Effort | Ownership and approval |
|---|---|---|---|---|
| 1 | Restore a visible details action in the mobile sheet, clarify its handle, and keep map/list navigation available at 900–1,099 px. | High | 1–2 days | Codex can fix the hidden controls within the approved design. Stitch should confirm any new expanded sheet layout or gesture behavior. |
| 2 | Clarify demo geography, search-zone meaning and GPS uncertainty. Add concise text alongside color and retain the manual path. | High | 1–2 days | Codex can improve labels and states. Stitch should review a new legend or overlay placement. |
| 3 | Complete the publication review with clues, difficulty, duration, anonymity and placement, plus edit links and specific safety guidance. Add a consequence confirmation for moderation removal. | High | 2–3 days | Stitch should approve review and moderation states. Codex implements the approved flows without changing authorization. |
| 4 | Establish an editorial archive and consistent artwork presentation. Make the discovery and publication next actions unambiguous. | High | 2–4 days | Stitch should approve gallery breakpoints, captions and success hierarchy. Codex implements the reusable components. |
| 5 | Add stable image fallbacks, improve search and filter layout, associate errors with fields and separate optional proof from required inputs. | Medium | 1–2 days | Codex can implement fallbacks and accessibility fixes. Stitch review is useful if the filter arrangement changes. |
| 6 | Refine form spacing, settings groups, management actions and desktop widths. Separate demo utilities from live account settings. | Medium | 2–3 days | Codex can apply approved spacing and semantics. Stitch should review new desktop layouts and grouped settings. |
| 7 | Polish icons, text wrapping, focus, motion and loading states. Perform a manual accessibility and device pass. | Medium / Low | 2–3 days | Codex handles implementation and tests. Review on real phones and with assistive technology. |

Total indicative engineering effort is 11–19 person-days. The estimates exclude stakeholder review time and any changes to campus policies.

## Proposed tokens

Retain the approved values in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). The following are proposed semantic uses and sizing targets, subject to review.

| Area | Proposal | Rationale |
|---|---|---|
| Color | Keep surface `#F8F8F5`, ink `#171717`, muted `#696B65`, accent `#BD4029` and GPS `#286BE0`. Reserve accent for selection and key state. | Maintains identity and makes the two map concepts distinct. Pair color with labels or line patterns. |
| Boundaries | Use `#DADAD4` for quiet dividers. Define a stronger accessible control boundary and focus token after contrast testing. | The existing outline is about 1.32:1 against the surface. It is too subtle as the sole indicator. |
| Type | Keep Space Grotesk for titles and Inter for body. Test 24/30 for the primary artwork title, 20/24 for section titles and 14/20 for body text. Retain 12/16 for secondary metadata. | Gives the artwork a clear entry point while keeping map labels compact. Check text at 200% zoom. |
| Space | Retain the 4 px base and 8, 12, 16, 24 and 32 px steps. Use 16 px mobile insets and 24 px desktop insets where space allows. | Reduces arbitrary gaps and repeated boxes. |
| Targets | Aim for 44 × 44 px on primary touch controls, including map controls and close actions. Keep adequate separation between adjacent actions. | Matches the existing design target and helps touch use. |
| Shape and motion | Keep 4, 6 and 8 px corners. Use 120 ms state feedback and up to 220 ms for an approved sheet transition. Disable nonessential motion when requested. | Keeps motion purposeful and consistent with the current system. |

## Component recommendations

### Explore and map

- Keep a persistent map/list switch at all supported widths. Make list access available if WebGL fails.
- Show the selected artwork, title, radius and a visible details action in the mobile panel. Either implement an approved drag interaction with a keyboard alternative or remove the misleading handle.
- Explain public search zones and device uncertainty with a concise legend and status text. Clearly label demo zones as fictional and avoid implying that provisional areas are approved.
- Keep attribution visible. Test map overlays at narrow widths and when the browser text size is increased.

### Artwork and collections

- Use an artwork image component with a reserved aspect ratio, meaningful alternative text and a neutral failure state. Avoid repeated copies of the same image on success and detail screens.
- Propose a responsive archive grid with captions and a personal filter. Use a single column when a second column would make captions or targets cramped.
- Give the title a stronger hierarchy. Keep status and category close to the artwork and use dividers for grouping where possible.

### Creation and discovery

- Keep step progress and a single primary action. Group required inputs, optional settings and safety guidance. Ensure sticky actions leave room for the last field and errors.
- Present public area selection and private placement clearly. Keep indoor building and floor selection independent of GPS.
- Review all submitted values before publication. Keep the discovery code private in live mode and make copying or recording it the first task after publication.
- Put code errors next to the input and associate them programmatically. Mark proof as optional. Lead success with the archive destination.

### Account and moderation

- Group account status, settings and sign-out. Keep demo-only account switching and reset in a clearly labelled development area.
- Show status, reason and context before moderation actions. Require confirmation for removal and show the result. Preserve server authorization and audit behavior.
- Use consistent empty, loading, offline and error treatments. Keep retry available where the operation is safe to retry.

## Design review gates

1. Request Stitch refinements for the mobile sheet states, archive grid, full review and safety confirmation, success hierarchy and moderation removal. Include 390, 768 and 1,440 px layouts and key error states.
2. Obtain approval for any changed layout or interaction before implementation. Existing token values and stack remain approved.
3. Implement the highest-priority accessibility and breakpoint fixes within the approved design. Capture before and after screenshots and verify core journeys at 360, 390, 768 and 1,440 px, plus the 900–1,099 px breakpoint.
4. Run TypeScript, lint, build and existing tests. Add regression checks for switch visibility, sheet actions, image fallback, keyboard focus and validation. Verify with a screen reader and a physical phone before the pilot.

## Exit criteria

- A user can identify and open a selected treasure without guessing at the panel interaction.
- Map and list remain reachable at every breakpoint, including when map rendering fails.
- Search zones, simulated or device location, and uncertainty are distinguishable without relying on color alone.
- Review includes all material publication fields and a clear safety confirmation. Destructive moderation actions communicate their consequences.
- Images fail gracefully without shifting the layout. Core flows remain usable with keyboard focus, reduced motion and enlarged text.
- The approved visual baseline is documented with screenshots and all relevant checks pass before a milestone is committed.
