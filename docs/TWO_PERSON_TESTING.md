# Two-person Android acceptance test

Use the [UNFOUND beta](https://unfound-beta.pages.dev) with two separate accounts. The owner is Account A and the invited explorer is Account B. Use the isolated Owner test lab only. Its map is fictional and does not represent the physical campus.

## Prepare both phones

- [ ] Open the beta in Chrome while online. Open [installation diagnostics](https://unfound-beta.pages.dev/explore?pwa-debug=1) and compare the running and deployed revision. Check for updates and reload if offered. For an installed copy, close and reopen it after updating.
- [ ] A signs in with the existing administrator account. In Profile → Owner test lab, open the test lab.
- [ ] A returns to the main campus in Profile, then chooses **Create test invitation** under Owner test lab. Enter a new email controlled by B. Copy the private activation link and share it privately with B. It expires after 30 minutes. Do not share A's password.
- [ ] B opens the link on their own phone, chooses a password and signs in with their own email. This invitation grants explorer access to the lab for seven days, without a real-campus membership or administrator privileges. A can revoke access from the lab controls in Profile.
- [ ] Both phones open Explore and show **Owner test lab · Isolated test environment**. Confirm the same fictional listings appear. If B is already signed into another account, sign out first.

## A creates an outdoor treasure

- [ ] Choose Hide. Select a harmless physical test object in a safe, publicly accessible place with permission. Use a photo from the phone, select a category, write a story and add clues.
- [ ] Choose Outdoor, select a point on the synthetic map and adjust the search radius. The synthetic point is for the lab only. Agree on a safe physical meeting place for this test.
- [ ] Confirm the location, review the details, confirm safe placement and publish. If testing creator confirmation, enable it before publishing.
- [ ] On the confirmation screen, copy the code and write it on paper attached to the object. Save it securely before leaving the screen. Never put it in photos, titles, stories or clues. Open View Treasure, then return to Explore.

## B discovers the object

- [ ] Find the same listing in Explore Map and Explore List. Open its details and read the clues. Check the object at the agreed safe place.
- [ ] Choose **I found it**. Enter an incorrect 32-character hexadecimal code and verify that the claim is refused. Then enter the code from the paper. Spaces and hyphens are accepted. A proof photo is optional.
- [ ] Tap **Verify & claim**. Expect either “Discovered and archived” or “Awaiting confirmation”. Open the archive and check the listing.
- [ ] If confirmation is required, A opens My Treasures → the listing → Review pending claims and confirms it. Refresh B's archive and check that it shows the confirmed discovery.

## Repeat and clean up

- [ ] Try claiming the same treasure again. It should be unavailable or rejected. Check that both devices show the same final status after refresh.
- [ ] Repeat with an indoor test treasure. Select a fictional building and floor; add a permitted room description if useful. Verify the marker, building and floor, photo display and claim result. Indoor GPS does not establish a room location.
- [ ] A uses the Owner test lab inventory to delete only the test treasures created for this run. Do not remove anyone else's records. Revoke B's lab access when testing is finished.

## Troubleshooting

| What happens | What to do |
| --- | --- |
| Invitation expired or already used | A creates a new invitation for an unused email. If activation already succeeded, sign in with the account instead. |
| No lab or listings | Check the signed-in account and the lab label, refresh while online, and ask A to check access. Do not request real-campus access for this test. |
| Code rejected | Check the paper and the selected listing. The code is shown only at publication and cannot be recovered. Wait if the app reports too many attempts. |
| Claim still pending | A reviews it in My Treasures. Refresh after confirmation; updates can take up to about 15 seconds. |
| Photo or update fails | Check the connection and retry. Check the revision in diagnostics before repeating the test. |

Record pass/fail and the revision only. Keep passwords, invitation links, discovery codes, student information and precise locations out of shared notes and screenshots.
