-- Epic 2, The challenge: members' posts on a week's challenge.
-- Members read posts only while the person who posted is still a member. Nobody changes a post.
create table public.challenge_posts (
  id uuid primary key,
  week_id uuid not null references public.weeks(id) on delete cascade,
  author_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  caption text not null default '' check (char_length(caption) <= 280),
  photo_path text not null unique,
  photo_type text not null check (photo_type in ('image/jpeg', 'image/png', 'image/webp')),
  created_at timestamptz not null default now(),
  check (photo_path = week_id::text || '/' || author_id::text || '/' || id::text)
);
create index challenge_posts_week_idx on public.challenge_posts (week_id, created_at desc);
create index challenge_posts_author_idx on public.challenge_posts (author_id);
alter table public.challenge_posts enable row level security;
revoke all on public.challenge_posts from anon, authenticated;
grant select on public.challenge_posts to authenticated;
create policy member_posts_read on public.challenge_posts for select to authenticated
using (public.is_member((select auth.uid())) and public.is_member(author_id));

-- Members see the display name of a member who has posted, and no one else's.
create policy member_names_read on public.profiles for select to authenticated
using (
  public.is_member((select auth.uid()))
  and exists (select 1 from public.challenge_posts p where p.author_id = profiles.id)
);
