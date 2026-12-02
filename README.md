# Week 19 | Make the changes and put it live

Long recipe titles now wrap on narrow screens. Chilli wrote down what to check before release, including joining, sign-in, recovery and a way back if the release fails.

The app and local Supabase Auth have joining closed. Before release, switch off new-user sign-ups in the hosted Supabase Auth settings and complete the signed-out checks in the [launch record](docs/course/week-19-launch.md).

## Where to look

- [Release checklist](docs/course/week-19-launch.md)
- [Narrow-screen styles](apps/web/src/styles.css)
- [Earlier member walkthrough](docs/course/week-18-member-test.md)

## How it was checked

In the course story, the fixes and earlier journeys passed on a phone at the test address before release. The live address passed its signed-out check on 11 November 2026.

The local course runner requires macOS and `lsof`.

## What comes next

Week 20 runs the security, payment and member-access checks before opening joining.
