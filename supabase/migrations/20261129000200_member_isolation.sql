-- Keep row-policy helpers outside PostgREST's exposed schemas. Policy references
-- follow the existing function OIDs. Rewrite the SQL bodies that refer by name.
create schema chilli_private;
revoke all on schema chilli_private from public, anon;
grant usage on schema chilli_private to authenticated;
alter function public.is_member(uuid) set schema chilli_private;
alter function public.is_founder(uuid) set schema chilli_private;
alter function public.is_demo(uuid) set schema chilli_private;

create or replace function chilli_private.is_member(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.members m where m.member_id = person)
    or public.has_paid_membership(person)
    or chilli_private.is_founder(person)
$$;

-- What the signed-in person may reach, for the screens.
create or replace function public.my_access() returns table (member boolean, founder boolean)
language sql stable security definer set search_path = ''
as $$
  select chilli_private.is_member((select auth.uid())), chilli_private.is_founder((select auth.uid()))
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;


create or replace function public.chilli_counts(post_ids uuid[])
returns table (post_id uuid, chillies integer)
language sql stable security definer set search_path = ''
as $$
  select c.post_id, count(*)::integer
  from public.chillies c
  join public.challenge_posts p on p.id = c.post_id
  where c.post_id = any(post_ids)
    and chilli_private.is_member((select auth.uid()))
    and chilli_private.is_member(p.author_id)
    and chilli_private.is_member(c.member_id)
  group by c.post_id
$$;

create or replace function public.post_replies(post_ids uuid[])
returns table (id uuid, post_id uuid, author text, is_founder boolean, body text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.post_id,
    coalesce(nullif(trim(p.display_name), ''), 'A Chilli member'),
    chilli_private.is_founder(r.author_id), r.body, r.created_at
  from public.challenge_replies r
  join public.challenge_posts cp on cp.id = r.post_id
  left join public.profiles p on p.id = r.author_id
  where r.post_id = any(post_ids)
    and chilli_private.is_member((select auth.uid()))
    and chilli_private.is_member(cp.author_id)
  order by r.created_at
$$;

create or replace function public.founder_members()
returns table (email text, joined_at timestamptz, source text, ends_at timestamptz, ended_reason text, is_test boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not chilli_private.is_founder((select auth.uid())) then
    raise exception 'NOT_FOUNDER' using errcode = '42501';
  end if;
  return query
    select m.email, m.joined_at, 'gumroad'::text, m.ends_at, m.ended_reason, m.is_test
    from public.memberships m
    union all
    select lower(u.email), p.added_at, 'practice'::text, null::timestamptz, null::text, true
    from public.members p join auth.users u on u.id = p.member_id
    union all
    select lower(u.email), min(p.starts_at), 'stripe'::text,
      coalesce(max(p.ends_at) filter (where not p.refunded), min(p.starts_at)),
      case when bool_and(p.refunded) then 'refunded'::text else null::text end, true
    from public.stripe_checkout_attempts a
    join public.stripe_paid_periods p on p.attempt = a.id
    join auth.users u on u.id = a.user_id
    where u.email is not null
    group by u.id
    order by 2 desc
    limit 500;
end
$$;

-- Reaction switches and raw tick reads must follow the same membership boundary.
drop policy own_chillies_read on public.chillies;
create policy own_chillies_read on public.chillies for select to authenticated
using ((select auth.uid()) = member_id and chilli_private.is_member((select auth.uid())));
drop policy own_chillies_delete on public.chillies;
create policy own_chillies_delete on public.chillies for delete to authenticated
using ((select auth.uid()) = member_id and chilli_private.is_member((select auth.uid())));

-- Save the exact Checkout session. A lost response can reuse the same Stripe
-- idempotency key within its retention window, without opening a second session.
alter table public.stripe_checkout_attempts add column checkout_session text unique;
grant select (id, created_at, checkout_session), update (checkout_session)
on public.stripe_checkout_attempts to service_role;

create function public.my_demo() returns boolean
language sql stable security definer set search_path = ''
as $$
  select chilli_private.is_demo((select auth.uid()))
    and not chilli_private.is_founder((select auth.uid()))
$$;
revoke all on function public.my_demo() from public, anon, authenticated;
grant execute on function public.my_demo() to authenticated;
