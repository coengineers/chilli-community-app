# Week 20 | Make your app safer

Chilli moved the week’s media behind a membership check. The app reuses an open Checkout session and clears saved screen data when one account replaces another in the same browser. The database also tightens access to member records.

In the course story, joining opened after the Week 20 checks passed. Follow the [Week 20 hardening record](docs/course/week-20-hardening.md#before-you-open-joining) before opening a live copy.

## Where to look

- [Ranked issues and fixes](docs/course/week-20-hardening.md)
- [Media access at the server](apps/api/src/index.ts)
- [Database isolation rules](supabase/migrations/20261129000200_member_isolation.sql)
- [Local security check](scripts/course-security.mjs)

## How it was checked

In the course story, the security, payment and member-access checks passed on a phone at the test address on Monday 16 November 2026. Joining then opened with live payments.

The local course runner requires macOS and `lsof`.

## What comes next

Week 21 records the pilot measures and what members said.
