# Week 15 | First journey

Home leads members to a recipe, a short video and one job for their plant. Members can tick each item as they go. Each account has its own progress.

## Where to look

- [First journey notes](docs/course/week-15-first-journey.md)
- [This week screen](apps/web/src/features/weeks/ThisWeek.tsx)
- [Progress controls](apps/web/src/features/weeks/ticks.tsx)
- [Local app setup](docs/DEVELOPING.md)
- [Database rules for ticks](supabase/migrations/20260923000200_ticks.sql)

## How it was checked

The course captured the journey locally, including the three items and progress controls. Its done test asks members to sign back in and find their ticks. The founder tested the journey on a phone on 28 October 2026. A tester passed the same steps on a phone at the test address on 29 October.

To run the basic checks, install Node 22.19 or later and pnpm 10.33.2. Run `pnpm install --frozen-lockfile` and `pnpm typecheck` in this folder. The first install needs internet access unless the packages are cached. Type-checking needs no accounts or keys. At this checkpoint TypeScript flags an old Files menu condition.

## What comes next

Week 16 lets members share a windowsill photo and note.
