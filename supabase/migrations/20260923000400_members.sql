-- Epic 2, The challenge: Chilli's member list.
-- A member can look up only their own place on it. Nobody changes it through the app:
-- Claude adds practice members on this computer, and Epic 3 adds paying members from Gumroad.
create table public.members (
  member_id uuid primary key references auth.users(id) on delete cascade,
  is_practice boolean not null default false,
  added_at timestamptz not null default now()
);
alter table public.members enable row level security;
revoke all on public.members from anon, authenticated;
grant select on public.members to authenticated;
create policy own_membership_read on public.members for select to authenticated
using ((select auth.uid()) = member_id);

-- True when the person is on the member list. Used by the row rules below and in later steps.
create function public.is_member(person uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.members m where m.member_id = person) $$;
revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated;
