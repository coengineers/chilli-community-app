-- Existing attempts are test data. Each database has one expected Stripe mode,
-- set by its owner. Practice and legacy grants are available in test mode only.
alter table public.stripe_checkout_attempts
  add column livemode boolean not null default false;

create table chilli_private.stripe_settings (
  singleton boolean primary key default true check (singleton),
  livemode boolean not null default false
);
insert into chilli_private.stripe_settings default values;
revoke all on chilli_private.stripe_settings from public, anon, authenticated, service_role;

-- The Worker checks this before serving a hosted app. It exposes only the mode.
create function public.stripe_livemode() returns boolean
language sql stable security definer set search_path = '' as $$
  select s.livemode from chilli_private.stripe_settings s where s.singleton
$$;
revoke all on function public.stripe_livemode() from public;
grant execute on function public.stripe_livemode() to anon, authenticated, service_role;

drop function public.open_stripe_checkout(uuid, text);
drop function public.apply_stripe_checkout_event(text, uuid, text, text, boolean, text, timestamptz, timestamptz, boolean);

create function public.open_stripe_checkout(person uuid, chosen_price text, payment_livemode boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  existing public.stripe_checkout_attempts;
  occupied integer;
begin
  if public.stripe_livemode() is distinct from payment_livemode or payment_livemode is null then
    raise exception 'Stripe mode does not match this database';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(8121720);
  if not exists (
    select 1 from auth.users u where u.id = person and u.email_confirmed_at is not null
  ) then return null; end if;
  select a.* into existing from public.stripe_checkout_attempts a
    where a.user_id = person and a.livemode = payment_livemode and (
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
    where a.livemode = payment_livemode and (
      not a.closed or exists (
        select 1 from public.stripe_paid_periods p
        where p.attempt = a.id and not p.refunded and p.ends_at > now()
      )
    );
  if occupied >= 20 then return null; end if;
  insert into public.stripe_checkout_attempts (user_id, price, livemode)
    values (person, chosen_price, payment_livemode)
    returning id into existing.id;
  return existing.id;
end
$$;

create function public.apply_stripe_checkout_event(
  event_id text, attempt_id uuid, chosen_price text, subscription_id text,
  closes boolean, invoice_id text, starts timestamptz, ends timestamptz, was_refunded boolean,
  payment_livemode boolean default false
) returns void language plpgsql security definer set search_path = '' as $$
declare
  existing public.stripe_checkout_attempts;
begin
  if public.stripe_livemode() is distinct from payment_livemode or payment_livemode is null then
    raise exception 'Stripe mode does not match this database';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(8121720);
  select a.* into existing from public.stripe_checkout_attempts a where a.id = attempt_id;
  if not found or existing.livemode <> payment_livemode or existing.price <> chosen_price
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
revoke all on function public.open_stripe_checkout(uuid, text, boolean) from public, anon, authenticated;
revoke all on function public.apply_stripe_checkout_event(text, uuid, text, text, boolean, text, timestamptz, timestamptz, boolean, boolean) from public, anon, authenticated;
grant execute on function public.open_stripe_checkout(uuid, text, boolean) to service_role;
grant execute on function public.apply_stripe_checkout_event(text, uuid, text, text, boolean, text, timestamptz, timestamptz, boolean, boolean) to service_role;

create or replace function public.has_paid_membership(person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.stripe_livemode() is false and exists (
    select 1 from public.memberships m
    where m.email = public.checked_email(person)
      and not m.is_test
      and (m.ends_at is null or m.ends_at > now())
  )) or exists (
    select 1
    from public.stripe_checkout_attempts a
    join public.stripe_paid_periods p on p.attempt = a.id
    where a.user_id = person and a.livemode = public.stripe_livemode() and not p.refunded
      and p.starts_at <= now() and p.ends_at > now()
  )
$$;

create or replace function chilli_private.is_member(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select (public.stripe_livemode() is false
      and exists (select 1 from public.members m where m.member_id = person))
    or public.has_paid_membership(person)
    or chilli_private.is_founder(person)
$$;

-- A member can check only their own membership history.
create or replace function public.my_membership_ended() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.stripe_checkout_attempts a
    join public.stripe_paid_periods p on p.attempt = a.id
    where a.user_id = (select auth.uid()) and a.livemode = public.stripe_livemode()
      and (p.refunded or p.ends_at <= now())
  ) or (public.stripe_livemode() is false and exists (
    select 1 from public.memberships m
    where m.email = public.checked_email((select auth.uid()))
      and not m.is_test and m.ends_at <= now()
  ))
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
      case when bool_and(p.refunded) then 'refunded'::text else null::text end, not a.livemode
    from public.stripe_checkout_attempts a
    join public.stripe_paid_periods p on p.attempt = a.id
    join auth.users u on u.id = a.user_id
    where u.email is not null
    group by u.id, a.livemode
    order by 2 desc
    limit 500;
end
$$;
