# Week 17 | Payments and access

Windowsill to Plate costs £8 a month, with up to 20 founding places.
Start signed in with a confirmed address and no grant. Open the membership page
and start Stripe test Checkout. The return page only reports that Stripe is
confirming payment. This week opens after an independently verified paid invoice.
The weekly post uses the same access check. Failed and unpaid sessions grant nothing.
A full refund removes that invoice's entitlement. Cancellation stops renewal,
and RLS checks actual paid-through time on every read. A partial refund keeps access.

For the test address, its owner needs to set the Chilli test-mode secret,
the test price ID, the signing secret and the isolated database's server-side
service key. The configured Stripe price must be £8 GBP recurring monthly.
Subscribe to `invoice.paid`, `charge.refunded`, `customer.subscription.deleted`
and `checkout.session.expired` at `/api/stripe/webhook`. Keep this database separate
from live membership data. The Worker uses the Stripe 2024-06-20 API object shape.
The current production and public demo Worker configurations cannot activate test Checkout.

On Monday 2 November 2026, before opening, Stripe test Checkout scheduled
the first £8 for 16 November. The return page said “Waiting for payment
confirmation.” This week stayed locked.

In a separate local check, a practice account with a seeded paid period
reached This week. A practice account with an ended period saw the locked
page.

A network failure
during checkout creation keeps a reservation. Retrying reuses it and Stripe's
idempotency window; an unresolved reservation needs reconciliation in the test
dashboard before an owner releases it. A full refund ends access for the refunded
period. I still give refunds and stop future renewals in Stripe by hand.

## Opening day

The first £8 falls due when week one opens, planned for Monday 16 November 2026 at midnight
in Europe/London. Before opening, Stripe Checkout anchors subscription billing
to that date with no proration. From opening onwards it starts billing on
Checkout completion. A return from Checkout confirms neither payment nor
access. A verified paid invoice for an active period grants access.
