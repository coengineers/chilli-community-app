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
the server. Hosted phone checks remain open. Local suite evidence is in the
course rework report and `scripts/course-security.mjs`.

Keep test and live Stripe data separate. Provider delivery, hosted email, backup
and restore of private files, and a live-owner practice-account walkthrough still
need evidence before release.
