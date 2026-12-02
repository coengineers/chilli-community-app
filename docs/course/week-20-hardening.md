# Week 20 | Harden the product

| Priority | Finding and affected people | Change |
| --- | --- | --- |
| High | A shared demo password was returned from app configuration. If the wrong account were configured, it could expose a member or founder login. | The public config carries a flag. The server first checks the account's read-only demo identity in the database and returns a scoped session only for that account. |
| High | Bundled weekly video and captions were separate public assets. | The Worker checks current membership before serving the bundled week media. Members' photos retain their private storage policy. |
| High | A retry after the provider's idempotency window could create another Checkout for a reserved seat. | Store and reuse the exact open Checkout session. A stale reservation without a recorded session needs operator reconciliation. |
| Medium | Authenticated callers could ask public RPC helpers whether another account was a member or founder. Expired members could read their own reaction rows. | Move policy helpers outside the exposed API schema and require active membership for the reaction reads. |
| Medium | A switch between two signed-in accounts on one browser could retain the previous actor's application cache. | Clear queries and remount the router when the authenticated account changes. |

Repeat with one active account and one locked account on the approved phone build.
Then walk the public demo as read-only and confirm that its password never leaves
the server. In the course story, the phone checks at the test address
passed on 16 November 2026. Local suite evidence is in the
course rework report and `scripts/course-security.mjs`.

## Before you open joining

On Monday 16 November, the course story runs the security, payment and
member-access checks before opening joining. Before switching on a live copy,
repeat those three checks on the test address. Keep test and live Stripe
credentials and Supabase projects separate. Apply the migrations to both.
The database starts in test mode. In the live project's SQL editor, set it
to live mode as the database owner.

```sql
update chilli_private.stripe_settings set livemode = true where singleton;
```

The Worker refuses to open a hosted copy if its mode and the database mode
differ. In the live database, a test payment, a practice place or an old
Gumroad sale gives no member access. The founder's list labels each Stripe
payment from the mode recorded when Checkout was opened.

Once the three checks pass, use the `live` Worker settings with `JOINING`
set to `open`, enable new-user sign-ups in the hosted Supabase Auth settings
and allow the app's `/membership` email confirmation redirect. Joining
takes a new member to the £8 monthly membership page.

Set the live Stripe price, API key, webhook signing secret and live database
service key in the host's settings using the names in
[.env.example](../../.env.example). Use the webhook events listed in the
[Week 17 payment notes](week-17-payments.md). Provider delivery, hosted email, backup
and restore of private files, and a live-owner practice-account walkthrough still
need evidence before opening a live copy.
