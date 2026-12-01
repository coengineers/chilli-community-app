-- Epic 1, This week: each member's own ticks on a week's three things.
-- A member reads, adds and removes only their own ticks, and only on a week that has opened.
create table public.ticks (
  member_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_id uuid not null references public.weeks(id) on delete cascade,
  thing text not null check (thing in ('recipe', 'video', 'post')),
  ticked_at timestamptz not null default now(),
  primary key (member_id, week_id, thing)
);
create index ticks_week_id_idx on public.ticks (week_id);
alter table public.ticks enable row level security;
revoke all on public.ticks from anon, authenticated;
grant select, insert, delete on public.ticks to authenticated;
create policy own_ticks_read on public.ticks for select to authenticated
using ((select auth.uid()) = member_id);
create policy own_ticks_insert on public.ticks for insert to authenticated
with check (
  (select auth.uid()) = member_id
  and exists (select 1 from public.weeks w where w.id = week_id and w.opens_at <= now())
);
create policy own_ticks_delete on public.ticks for delete to authenticated
using ((select auth.uid()) = member_id);
