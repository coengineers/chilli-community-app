# Week 16 | Next journey

Members can add a photo and a note to the shared windowsill, see other members’ posts and react with a chilli. Only the author can remove their post. Photos stay in private storage, and members keep their own ticks and files.

## Where to look

- [Weekly post notes](docs/course/week-16-next-journey.md)
- [Community screen](apps/web/src/features/challenge/WeekPosts.tsx)
- [Photo storage rules](supabase/migrations/20260923000600_challenge_photos.sql)
- [Rules for removing a post](supabase/migrations/20260923000800_remove_own_posts.sql)

## How it was checked

The course captured the post and shared view locally. The done test covers what another member can see and what only the author can do. Both done tests passed on the tester's phone, with no help, on 31 October 2026.

## What comes next

Week 17 adds test payments and ties membership to access.
