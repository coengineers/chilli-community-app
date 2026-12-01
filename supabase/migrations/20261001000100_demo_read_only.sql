-- The hosted demo: one shared member login that can look at everything and change nothing.
-- The rules are in the database, so they hold however the request arrives (the app, the API, a script).
-- A normal app has no rows in demo_users, so none of this changes anything for it.
create table public.demo_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.demo_users enable row level security;
revoke all on public.demo_users from anon, authenticated;

create function public.is_demo(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.demo_users d where d.user_id = person) $$;
revoke all on function public.is_demo(uuid) from public, anon;
grant execute on function public.is_demo(uuid) to authenticated;

-- Restrictive rules are added to every other rule: a demo user is refused whatever else allows.
create policy demo_no_insert on public.profiles as restrictive for insert to authenticated
with check (not public.is_demo((select auth.uid())));
create policy demo_no_update on public.profiles as restrictive for update to authenticated
using (not public.is_demo((select auth.uid()))) with check (not public.is_demo((select auth.uid())));

create policy demo_no_insert on public.ticks as restrictive for insert to authenticated
with check (not public.is_demo((select auth.uid())));
create policy demo_no_delete on public.ticks as restrictive for delete to authenticated
using (not public.is_demo((select auth.uid())));

create policy demo_no_insert on public.challenge_posts as restrictive for insert to authenticated
with check (not public.is_demo((select auth.uid())));
create policy demo_no_delete on public.challenge_posts as restrictive for delete to authenticated
using (not public.is_demo((select auth.uid())));

create policy demo_no_insert on public.chillies as restrictive for insert to authenticated
with check (not public.is_demo((select auth.uid())));
create policy demo_no_delete on public.chillies as restrictive for delete to authenticated
using (not public.is_demo((select auth.uid())));

create policy demo_no_insert on public.weeks as restrictive for insert to authenticated
with check (not public.is_demo((select auth.uid())));

-- Files: no uploads, replacements or removals in any bucket.
create policy demo_no_insert on storage.objects as restrictive for insert to authenticated
with check (not public.is_demo((select auth.uid())));
create policy demo_no_update on storage.objects as restrictive for update to authenticated
using (not public.is_demo((select auth.uid()))) with check (not public.is_demo((select auth.uid())));
create policy demo_no_delete on storage.objects as restrictive for delete to authenticated
using (not public.is_demo((select auth.uid())));

-- The shared login must stay shared: nobody signed in as the demo user can change its email or password.
create function public.keep_demo_login() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.demo_users d where d.user_id = old.id)
    and (
      new.email is distinct from old.email
      or new.encrypted_password is distinct from old.encrypted_password
      or new.phone is distinct from old.phone
      or new.email_change is distinct from old.email_change
    )
  then
    raise exception 'Demo: nothing you do here is saved.' using errcode = '42501';
  end if;
  return new;
end
$$;
revoke all on function public.keep_demo_login() from public, anon, authenticated;
create trigger keep_demo_login before update on auth.users
for each row execute function public.keep_demo_login();
