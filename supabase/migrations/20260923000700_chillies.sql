-- Epic 2, The challenge: members give a chilli to other members' posts.
-- One per member per post, never on their own post. Members see the counts, never who gave them.
create table public.chillies (
  post_id uuid not null references public.challenge_posts(id) on delete cascade,
  member_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  given_at timestamptz not null default now(),
  primary key (post_id, member_id)
);
create index chillies_member_idx on public.chillies (member_id);
alter table public.chillies enable row level security;
revoke all on public.chillies from anon, authenticated;
grant select, delete on public.chillies to authenticated;
grant insert (post_id) on public.chillies to authenticated;
create policy own_chillies_read on public.chillies for select to authenticated
using ((select auth.uid()) = member_id);
create policy own_chillies_insert on public.chillies for insert to authenticated
with check (
  (select auth.uid()) = member_id
  and public.is_member((select auth.uid()))
  and exists (
    select 1 from public.challenge_posts p
    where p.id = post_id and p.author_id <> (select auth.uid())
  )
);
create policy own_chillies_delete on public.chillies for delete to authenticated
using ((select auth.uid()) = member_id);

-- Each post's chilli count, for a member only, counting chillies from members on posts by members.
create function public.chilli_counts(post_ids uuid[])
returns table (post_id uuid, chillies integer)
language sql stable security definer set search_path = ''
as $$
  select c.post_id, count(*)::integer
  from public.chillies c
  join public.challenge_posts p on p.id = c.post_id
  where c.post_id = any(post_ids)
    and public.is_member((select auth.uid()))
    and public.is_member(p.author_id)
    and public.is_member(c.member_id)
  group by c.post_id
$$;
revoke all on function public.chilli_counts(uuid[]) from public, anon;
grant execute on function public.chilli_counts(uuid[]) to authenticated;
