-- Epic 3, Members and publishing: the week's content is for members only.
-- A member is someone with a paid membership (filled by Gumroad sale notifications in a later step),
-- a practice member added on this computer (Epic 2), or the founder. Everyone is known by their checked email.

-- The founder list: the founder’s email. Nobody reads or changes it through the app; Claude adds it once.
create table public.founders (
  email text primary key check (email = lower(email) and char_length(email) between 3 and 320),
  added_at timestamptz not null default now()
);
alter table public.founders enable row level security;
revoke all on public.founders from anon, authenticated;

-- Paid memberships, one per email. Nobody changes them through the app: only a genuine
-- Gumroad notification does (a later step). The founder reads them through founder_members().
create table public.memberships (
  email text primary key check (email = lower(email) and char_length(email) between 3 and 320),
  sale_id text check (sale_id is null or char_length(sale_id) <= 200),
  subscription_id text check (subscription_id is null or char_length(subscription_id) <= 200),
  joined_at timestamptz not null default now(),
  ends_at timestamptz,
  ended_reason text check (
    ended_reason is null
    or ended_reason in ('refunded', 'cancelled', 'failed_payment', 'fixed_subscription_period_ended')
  ),
  is_test boolean not null default false,
  updated_at timestamptz not null default now()
);
create index memberships_subscription_idx on public.memberships (subscription_id);
alter table public.memberships enable row level security;
revoke all on public.memberships from anon, authenticated;

-- A person's email, only once it has been checked (an email link, or a checked sign-up).
create function public.checked_email(person uuid) returns text
language sql stable security definer set search_path = ''
as $$
  select lower(u.email) from auth.users u
  where u.id = person and u.email_confirmed_at is not null
$$;
revoke all on function public.checked_email(uuid) from public, anon, authenticated;

create function public.is_founder(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.founders f where f.email = public.checked_email(person)
  )
$$;
revoke all on function public.is_founder(uuid) from public, anon;
grant execute on function public.is_founder(uuid) to authenticated;

-- A membership is active from the day it starts until its end, if it has one.
create function public.has_paid_membership(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.email = public.checked_email(person)
      and (m.ends_at is null or m.ends_at > now())
  )
$$;
revoke all on function public.has_paid_membership(uuid) from public, anon, authenticated;

-- Replaces Epic 2's rule: practice members, paid members and the founder are members.
-- Every row rule that already asks is_member() (posts, photos, chillies, names) follows.
create or replace function public.is_member(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.members m where m.member_id = person)
    or public.has_paid_membership(person)
    or public.is_founder(person)
$$;

-- What the signed-in person may reach, for the screens.
create function public.my_access() returns table (member boolean, founder boolean)
language sql stable security definer set search_path = ''
as $$
  select public.is_member((select auth.uid())), public.is_founder((select auth.uid()))
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;

-- Weeks: members read open weeks only; the founder reads every week, scheduled ones too.
drop policy open_weeks_read on public.weeks;
create policy member_open_weeks_read on public.weeks for select to authenticated
using (opens_at <= now() and public.is_member((select auth.uid())));
create policy founder_weeks_read on public.weeks for select to authenticated
using (public.is_founder((select auth.uid())));

-- Ticks: only members add them, on a week that has opened.
drop policy own_ticks_insert on public.ticks;
create policy own_ticks_insert on public.ticks for insert to authenticated
with check (
  (select auth.uid()) = member_id
  and public.is_member((select auth.uid()))
  and exists (select 1 from public.weeks w where w.id = week_id and w.opens_at <= now())
);

-- Pages from the start: members only.
drop policy start_pages_read on public.start_pages;
create policy member_start_pages_read on public.start_pages for select to authenticated
using (public.is_member((select auth.uid())));
