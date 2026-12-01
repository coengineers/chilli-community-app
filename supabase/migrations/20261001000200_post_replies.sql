-- Replies under members' posts, read-only for now: a member sees the replies on posts by members.
-- Nobody writes a reply through the app yet (there is no grant), so rows come only from the
-- founder's tools. The table is closed; members read it through post_replies(), which also says
-- whether a reply is from the founder, so a reply from Priya can be marked.
create table public.challenge_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.challenge_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);
create index challenge_replies_post_idx on public.challenge_replies (post_id, created_at);
alter table public.challenge_replies enable row level security;
revoke all on public.challenge_replies from anon, authenticated;

create function public.post_replies(post_ids uuid[])
returns table (id uuid, post_id uuid, author text, is_founder boolean, body text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.post_id,
    coalesce(nullif(trim(p.display_name), ''), 'A Chilli member'),
    public.is_founder(r.author_id), r.body, r.created_at
  from public.challenge_replies r
  join public.challenge_posts cp on cp.id = r.post_id
  left join public.profiles p on p.id = r.author_id
  where r.post_id = any(post_ids)
    and public.is_member((select auth.uid()))
    and public.is_member(cp.author_id)
  order by r.created_at
$$;
revoke all on function public.post_replies(uuid[]) from public, anon;
grant execute on function public.post_replies(uuid[]) to authenticated;
