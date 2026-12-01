-- A member can check only their own membership history.
create function public.my_membership_ended() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.stripe_checkout_attempts a
    join public.stripe_paid_periods p on p.attempt = a.id
    where a.user_id = (select auth.uid())
      and (p.refunded or p.ends_at <= now())
  ) or exists (
    select 1 from public.memberships m
    where m.email = public.checked_email((select auth.uid()))
      and not m.is_test and m.ends_at <= now()
  )
$$;
revoke all on function public.my_membership_ended() from public, anon;
grant execute on function public.my_membership_ended() to authenticated;
