# Week 18 | Acceptance test

Member story: a new member has joined and wants to know what to cook and do for
their plant this week. They want to keep their progress and share a windowsill photo.

| Goal on the member's phone | What should happen | 390 px Chrome, local |
| --- | --- | --- |
| Sign into a practice account with a paid period | Reach Home | Pass |
| Find this week’s three things | Recipe and ingredients, playable video and a plant job, within the screen | Pass |
| Tick the recipe and post a photo | See the saved tick and post after a reload | Pass |

The browser automation in `scripts/course-main-path.mjs` ran once. It used the local database and a seeded Stripe test paid period. On
Thursday 5 November 2026 a new tester followed the same steps on their phone
at the test address. The findings are graded below. In
an earlier check, a different tester asked for a new link after theirs
expired and signed in successfully.

| 5 November tester’s observation | Grade and disposition | Repeat |
| --- | --- | --- |
| Join link expired | Serious. Recover with a new link. | Repeat with a new and an expired link on the approved test address. |
| Photo sideways | Annoying. Existing photo processing uses embedded camera orientation. | Use a rotated phone photo on the test build. Open. |
| Chilli appeared after reload | Annoying. Check current reaction updates. | Click a chilli and see the count before reloading. Open for this build. |
| No way to join from the locked page | Annoying. Week 17 adds the membership link. | Start locked, open membership, see £8 a month and test Checkout. |
| Recipe name clipped | Cosmetic. Keep as Week 19's small responsive change. | On a phone, open a long recipe title and see it wrap. |

