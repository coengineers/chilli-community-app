# Week 19 | Make the changes and put it live

Long recipe titles now wrap on narrow screens. Chilli wrote down what to check before release, including joining, sign-in, recovery and a way back if the release fails.

Joining is closed. The sign-in screen says so and sign-up is off.

## Where to look

- [Release checklist](docs/course/week-19-launch.md)
- [Narrow-screen styles](apps/web/src/styles.css)
- [Earlier member walkthrough](docs/course/week-18-member-test.md)

## How it was checked

The release notes carry forward the local browser pass from Week 18. The revised recipe title and signed-out route still needed a hosted phone check.

The local course runner requires macOS and `lsof`.

## What comes next

Week 20 runs the security, payment and member-access checks before opening joining.
