# Week 19 | Put the product live

In the course story, the app went live on Tuesday 10 November 2026 with
joining closed until the Week 20 checks passed.

The landing page says joining opens soon. In the app, `JOINING` is set to
`closed`, the sign-in screen explains when founding places open, and local
Supabase Auth refuses new accounts. Before publishing, switch off new-user
sign-ups in the hosted Supabase Auth settings. Prepare a practice account
in that project before release. On the candidate, check that a signed-out
visitor cannot create an account with a password or a one-time email link,
then sign in with the practice account.

| Check | Evidence and status |
| --- | --- |
| Fixes and earlier journeys | Retested on a phone at the test address on Saturday 7 November 2026. All passed but the photo. It passed after a second fix on Tuesday 10 November. Only then did the app go live. |
| Agreed app changes | Week 17 gives the locked page a membership link. The recipe title can wrap inside its card. Verify both from the reviewed test build. |
| Signed-out route | The course check passed in a private window at the live address on Wednesday 11 November 2026. Password sign-up and the email link for a new address were refused. The prepared practice account could sign in. |
| Data and settings | Owner checks additive migration order, separate test database, email confirmation and recovery, HTTPS, privacy and terms, supported backups including private files. Open. |
| Stripe | Test Checkout and delivery need a Chilli test account. The demo and production Worker environments leave the checkout closed. |
| Joining and pilot | Keep joining closed until the Week 20 security, payment and member-access checks pass. |
| Way back | Record the current Worker version, then restore it from the Cloudflare dashboard if needed. Check schema compatibility first. Data recovery uses tested backups and a corrective forward migration. The holding page route is a separate owner decision. |

The owner's later deployment should use an approved revision and the verified test
Worker with separate data before touching the existing public demo Worker. Keep the
landing’s current destination until the replacement has been walked. In the
course story, a tester repeated the fixes on the live app with the practice
account on Wednesday 11 November 2026.
