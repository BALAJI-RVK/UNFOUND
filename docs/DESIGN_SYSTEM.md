# UNFOUND design system

## Source

The approved Stitch export is preserved locally in `Designs/stitch-export/`. Its extracted reference is in `Designs/stitch-reference/`. Both directories are excluded from Git because the export repeats assets and includes sample profile information. The source calls the visual system Contemporary Swiss Cartography. Generated HTML is a reference only. The application uses independently implemented React components.

The export contains mobile Explore map, Explore list, treasure details, Hide, location selection, review and publish, claim, discovery success, archive, profile, my treasures, authentication and moderation screens, plus a 1440 × 900 desktop Explore map. Each of the 14 screen folders contains a screenshot and generated HTML. The four repeated artwork images are deduplicated as JPEGs in `public/artworks/`. These are sample design assets, not live campus data.

## Color

| Token | Value | Use |
|---|---|---|
| Surface | #F8F8F5 | Main background |
| Ink | #171717 | Text and primary actions |
| Surface low | #FCFCF9 | Controls |
| Surface container | #F1F1EE | Secondary surfaces |
| Surface high | #E2E3E0 | Stronger tonal separation |
| Muted | #696B65 | Secondary text |
| Outline | #DADAD4 | One pixel borders |
| Outline variant | #C6C7C4 | Stronger borders |
| Accent | #BD4029 | Selected zones and active states |
| Accent tint | #FFEDE9 | Accent background |
| Accent tint text | #8A1B08 | Text on accent tint |
| GPS | #286BE0 | Location indicator |
| GPS tint | #EEF0FF | Location background |
| GPS tint text | #002D6E | Text on GPS tint |
| Map ground | #EFEFE9 | Map base |
| Map park | #DDE6D5 | Green areas |
| Map building | #E3E3DC | Buildings |
| Map road | #FFFFFF | Roads |
| Map water | #D5E3EE | Water |

## Type and spacing

Space Grotesk is used for the wordmark and headings. Inter is used for controls, body text and metadata. Use tabular figures for distances and counts. Wordmark is 24/28 at weight 700, headings 20/24 and 16/20 at weight 600. Body is 14/20 or 12/16. Labels use 12/16 at weight 500.

Use a 4 and 8 pixel grid with 12, 16, 24 and 32 pixel spacing. Aim for 44 pixel touch targets. Corners are 4, 6 or 8 pixels. Reserve circles for avatars, location and search zones. Use borders and tonal changes for hierarchy.

## Interaction

Use 120 ms ease out for state changes and 220 ms with cubic-bezier(0.2, 0, 0, 1) for drawer expansion. Respect reduced motion. Provide visible focus, accessible names and keyboard support. Avoid gradients, glass effects, heavy shadows, decorative badges and ornamental map symbols.

Mobile Explore uses a map with a bottom discovery panel and bottom navigation. Desktop uses a wide map and a right detail panel. Use concise sentence case labels and distinguish search zones from exact hiding positions. MapLibre now renders the local, attributed OSM extract using the approved palette. The boundary is provisional and treasure content remains fictional.

## Route references

| Stitch screen | Route |
|---|---|
| Explore map and desktop | `/explore` |
| Explore list | `/explore/list` |
| Treasure details | `/treasures/:id` |
| Hide | `/hide` |
| Location selection | `/hide/location` |
| Review and publish | `/hide/review` |
| Publish confirmation | `/publish-confirmation` |
| Claim | `/claim/:id` |
| Discovery success | `/discovery/success` |
| Archive | `/archive` |
| Profile | `/profile` |
| My treasures | `/my-treasures` |
| Authentication | `/auth` |
| Moderation | `/moderation` |

The routes use sample content and simulate authentication, publishing, verification and moderation locally.
