# Week 19 | Put the product live

Release candidate: `week-19` on the local Chilli course branch.
[Local test address](http://127.0.0.1:21925).
The vault records the launch on 10 November, with joining closed until
the Week 20 checks pass.

The landing page says joining opens soon. In the app, `JOINING` is set to
`closed`, the sign-in screen explains when founding places open, and local
Supabase Auth refuses new accounts. Before publishing, switch off new-user
sign-ups in the hosted Supabase Auth settings. Prepare a practice account
in that project before release.

| Check | Evidence and status |
| --- | --- |
| Walkthrough and earlier journeys | Week 18 local main path passed. Real phone repeats for expired link, rotated photo and the chilli reaction are open. |
| Agreed app changes | Week 17 gives the locked page a membership link. The recipe title can wrap inside its card. Verify both from the reviewed test build. |
| Signed-out route | From the landing page, open the app in a signed-out private window and check that it offers sign-in. Against the hosted Supabase Auth project, confirm that it refuses password sign-up and a one-time email link request for a new address. Then sign in with the prepared practice account. Complete this check before release. |
| Data and settings | Owner checks additive migration order, separate test database, email confirmation and recovery, HTTPS, privacy and terms, supported backups including private files. Open. |
| Stripe | Test Checkout and delivery need a Chilli test account. The demo and production Worker environments leave the checkout closed. |
| Joining and pilot | Keep joining closed until the Week 20 security, payment and member-access checks pass. |
| Way back | Record the current Worker version, then restore it from the Cloudflare dashboard if needed. Check schema compatibility first. Data recovery uses tested backups and a corrective forward migration. The holding page route is a separate owner decision. |

The owner's later deployment should use an approved revision and the verified test
Worker with separate data before touching the existing public demo Worker. Keep the
landing's current destination until the replacement has been walked. Priya's fresh
test participant and live repeats are open.
