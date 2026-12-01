-- Epic 1, This week: the two pages every member has from the start
-- (the windowsill starter list and the rescue card). Members read them; nobody writes them through the app.
create table public.start_pages (
  slug text primary key check (slug ~ '^[a-z][a-z-]{1,40}$'),
  position integer not null,
  title text not null check (char_length(title) between 1 and 80),
  summary text not null,
  intro text not null,
  is_draft boolean not null default true,
  photo jsonb check (photo is null or jsonb_typeof(photo) = 'object'),
  sections jsonb not null check (jsonb_typeof(sections) = 'array')
);
alter table public.start_pages enable row level security;
revoke all on public.start_pages from anon, authenticated;
grant select on public.start_pages to authenticated;
create policy start_pages_read on public.start_pages for select to authenticated using (true);
