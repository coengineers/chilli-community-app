# Week 19 | Put the product live

Release candidate: `week-19` on the local Chilli course branch.
[Local test address](http://127.0.0.1:21925).
The vault records the October launch on 13 October and joining from 19 October.
There is no release or opening date for this candidate.

| Check | Evidence and status |
| --- | --- |
| Walkthrough and earlier journeys | Week 18 local main path passed. Real phone repeats for expired link, rotated photo and the chilli reaction are open. |
| Agreed app changes | Week 17 gives the locked page a membership link. The recipe title can wrap inside its card. Verify both from the reviewed test build. |
| Signed-out route | Existing landing headline → offer → app sign-in → membership. Production walk remains open. |
| Data and settings | Owner checks additive migration order, separate test database, email confirmation and recovery, HTTPS, privacy and terms, supported backups including private files. Open. |
| Stripe | Test Checkout and delivery need a Chilli test account. The demo and production Worker environments leave the checkout closed. |
| Joining and pilot | Keep joining closed until the owner confirms the approved release, price terms, repeat checks and pilot date. |
| Way back | Record the current Worker version, then restore it from the Cloudflare dashboard if needed. Check schema compatibility first. Data recovery uses tested backups and a corrective forward migration. The holding page route is a separate owner decision. |

The owner's later deployment should use an approved revision and the verified test
Worker with separate data before touching the existing public demo Worker. Keep the
landing's current destination until the replacement has been walked. Priya's fresh
test participant and live repeats are open.
