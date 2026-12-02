# Week 20 | Make your app safer

Chilli moved the week’s media behind a membership check. The app reuses an open Checkout session and clears saved screen data when one account replaces another in the same browser. The database also tightens access to member records.

In the course story, joining opened after the Week 20 checks passed. Follow the [Week 20 fix record](docs/course/week-20-fix-record.md#before-you-open-joining) before opening a live copy.

## Where to look

- [Ranked issues and fixes](docs/course/week-20-fix-record.md)
- [Media access at the server](apps/api/src/index.ts)
- [Database isolation rules](supabase/migrations/20261129000200_member_isolation.sql)
- [Local security check](scripts/course-security.mjs)

## How it was checked

The course’s local security suite passed three cases against the local app and database, with Stripe requests mocked. A hosted phone repeat remained open.

The local course runner requires macOS and `lsof`.

## What comes next

Week 21 records the pilot measures and what members said.
