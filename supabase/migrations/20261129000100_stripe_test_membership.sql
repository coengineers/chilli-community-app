-- Stripe test grants are keyed to the authenticated user, never a form email.
-- Keep the earlier Chilli entitlement tables and migrations for existing data.
create table public.stripe_checkout_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  price text not null,
  created_at timestamptz not null default now(),
  subscription text unique,
  closed boolean not null default false
);
create index stripe_attempt_user on public.stripe_checkout_attempts(user_id);
create table public.stripe_paid_periods (
  invoice text primary key,
  attempt uuid not null references public.stripe_checkout_attempts(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  refunded boolean not null
);
create index stripe_period_attempt on public.stripe_paid_periods(attempt, ends_at);
create table public.stripe_processed_events (id text primary key);
alter table public.stripe_checkout_attempts enable row level security;
alter table public.stripe_paid_periods enable row level security;
alter table public.stripe_processed_events enable row level security;
revoke all on public.stripe_checkout_attempts, public.stripe_paid_periods, public.stripe_processed_events
  from public, anon, authenticated;

-- The lock serialises reservations. A seat stays reserved until Stripe confirms
-- its session expired or its subscription ended and the paid period ran out.
create function public.open_stripe_checkout(person uuid, chosen_price text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  existing public.stripe_checkout_attempts;
  occupied integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(8121720);
  if not exists (
    select 1 from auth.users u where u.id = person and u.email_confirmed_at is not null
  ) then return null; end if;
  select a.* into existing from public.stripe_checkout_attempts a
    where a.user_id = person and (
      not a.closed or exists (
        select 1 from public.stripe_paid_periods p
        where p.attempt = a.id and not p.refunded and p.ends_at > now()
      )
    ) order by a.created_at desc limit 1;
  if found then
    if existing.closed or existing.subscription is not null or existing.price <> chosen_price then
      return null;
    end if;
    return existing.id;
  end if;
  select count(distinct a.user_id) into occupied from public.stripe_checkout_attempts a
    where not a.closed or exists (
      select 1 from public.stripe_paid_periods p
      where p.attempt = a.id and not p.refunded and p.ends_at > now()
    );
  if occupied >= 20 then return null; end if;
  insert into public.stripe_checkout_attempts (user_id, price) values (person, chosen_price)
    returning id into existing.id;
  return existing.id;
end
$$;

create function public.apply_stripe_checkout_event(
  event_id text, attempt_id uuid, chosen_price text, subscription_id text,
  closes boolean, invoice_id text, starts timestamptz, ends timestamptz, was_refunded boolean
) returns void language plpgsql security definer set search_path = '' as $$
declare
  existing public.stripe_checkout_attempts;
begin
  perform pg_catalog.pg_advisory_xact_lock(8121720);
  select a.* into existing from public.stripe_checkout_attempts a where a.id = attempt_id;
  if not found or existing.price <> chosen_price
     or (subscription_id is not null and existing.subscription is not null
         and existing.subscription <> subscription_id) then
    raise exception 'Unexpected checkout attempt';
  end if;
  insert into public.stripe_processed_events values (event_id) on conflict do nothing;
  if not found then return; end if;

  update public.stripe_checkout_attempts
    set subscription = coalesce(subscription, subscription_id),
        closed = closed or (closes and (subscription_id is not null or subscription is null))
    where id = attempt_id;

  if invoice_id is not null then
    insert into public.stripe_paid_periods values (invoice_id, attempt_id, starts, ends, was_refunded)
      on conflict (invoice) do update set refunded = stripe_paid_periods.refunded or excluded.refunded
      where stripe_paid_periods.attempt = excluded.attempt;
  end if;
end
$$;
revoke all on function public.open_stripe_checkout(uuid, text) from public, anon, authenticated;
revoke all on function public.apply_stripe_checkout_event(text, uuid, text, text, boolean, text, timestamptz, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.open_stripe_checkout(uuid, text) to service_role;
grant execute on function public.apply_stripe_checkout_event(text, uuid, text, text, boolean, text, timestamptz, timestamptz, boolean) to service_role;

create or replace function public.has_paid_membership(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.email = public.checked_email(person)
      and not m.is_test
      and (m.ends_at is null or m.ends_at > now())
  ) or exists (
    select 1
    from public.stripe_checkout_attempts a
    join public.stripe_paid_periods p on p.attempt = a.id
    where a.user_id = person and not p.refunded
      and p.starts_at <= now() and p.ends_at > now()
  )
$$;

-- The previous write policy already required active membership. Apply the same
-- gate to direct reads and deletes of ticks, including after paid-through ends.
drop policy own_ticks_read on public.ticks;
create policy own_ticks_read on public.ticks for select to authenticated
using ((select auth.uid()) = member_id and public.is_member((select auth.uid())));
drop policy own_ticks_delete on public.ticks;
create policy own_ticks_delete on public.ticks for delete to authenticated
using ((select auth.uid()) = member_id and public.is_member((select auth.uid())));

-- Old unsigned payment ingress stays closed even if called directly.
revoke execute on function public.gumroad_notification(text, jsonb)
  from public, anon, authenticated;
revoke execute on function public.connect_gumroad(text) from public, anon, authenticated;
revoke execute on function public.gumroad_status() from public, anon, authenticated;

create or replace function public.founder_members()
returns table (email text, joined_at timestamptz, source text, ends_at timestamptz, ended_reason text, is_test boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_founder((select auth.uid())) then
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
