-- Epic 1, This week: the weeks members see once they have opened.
-- Members read open weeks only. Nobody writes them through the app yet (the founder’s area is Epic 3).
create table public.weeks (
  id uuid primary key default gen_random_uuid(),
  number integer not null unique check (number >= 0),
  title text not null check (char_length(title) between 1 and 80),
  is_test boolean not null default false,
  is_draft boolean not null default false,
  opens_at timestamptz not null,
  recipe jsonb not null check (jsonb_typeof(recipe) = 'object'),
  video jsonb not null check (jsonb_typeof(video) = 'object'),
  post jsonb not null check (jsonb_typeof(post) = 'object')
);
create index weeks_opens_at_idx on public.weeks (opens_at desc);
alter table public.weeks enable row level security;
revoke all on public.weeks from anon, authenticated;
grant select on public.weeks to authenticated;
create policy open_weeks_read on public.weeks for select to authenticated using (opens_at <= now());
