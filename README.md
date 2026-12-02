# Week 21 | Open the pilot

Chilli planned a six-week pilot and tracked joining, ticks and posts. The founder’s area records six invitations and four joins. A member asked for a Tuesday reminder, so the founder added it to their plan and sends it by hand.

Joining opened after the three checks passed.

In the course story, joining opened after the Week 20 checks passed. Follow the [Week 20 fix record](docs/course/week-20-fix-record.md#before-you-open-joining) before opening a live copy. The pilot runs from 17 November to 27 December, and the feedback log records people by role.

## Where to look

- [Pilot plan and measures](docs/course/week-21-pilot.md)
- [Feedback log](docs/course/week-21-feedback.md)
- [Founder’s area](apps/web/src/features/founder/FounderArea.tsx)
- [Local app guide](docs/course/local.md)

## How it was checked

The course recorded the four joins. It left later tick and post counts unmeasured. The previous local security checks cover the app’s membership boundaries.

To run the basic checks, install Node 22.19 or later and pnpm 10.33.2. Run `pnpm install --frozen-lockfile` and `pnpm typecheck` in this folder. The first install needs internet access unless the packages are cached. Type-checking needs no accounts or keys.

The local course runner requires macOS and `lsof`.

## What comes next

Week 22 builds a warm prospect list in your contacts. Record why each person is a fit and take one next step.
