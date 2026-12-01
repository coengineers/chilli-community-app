# Week 17 | Payments and access

Chilli added a membership page for the £8 monthly offer and set aside up to 20 places. Stripe test Checkout starts the payment. A verified paid invoice opens the member pages. Cancelling keeps access until the paid period ends. A full refund removes access for that invoice.

## Where to look

- [Payments and access notes](docs/course/week-17-payments.md)
- [Membership screen](apps/web/src/features/members/Access.tsx)
- [Stripe connection](apps/api/src/modules/members/infrastructure/stripe.ts)
- [Membership database rules](supabase/migrations/20261129000100_stripe_test_membership.sql)

## How it was checked

Local practice accounts showed the locked and paid views. The later local suite used mock Stripe events. Sending and receiving real Stripe test events requires your own Stripe test credentials, price and HTTPS test address.

Week one is planned to open on Monday 16 November 2026.

The local course runner requires macOS and `lsof`.

## What comes next

Week 18 follows the member journey on a phone-sized screen.
