-- Epic 3, Members and publishing: the founder adds next week and picks when it opens.
-- Only the founder adds a week. Nobody changes or removes one through the app once saved.
-- Members see it from its opening time (Epic 1's rule); nothing runs on a timer.
grant insert (id, number, title, opens_at, recipe, video, post) on public.weeks to authenticated;
create policy founder_weeks_insert on public.weeks for insert to authenticated
with check (public.is_founder((select auth.uid())));

-- The week's recipe photo: a private file, up to 2 MB, JPG, PNG or WebP, at <week>/recipe.
-- The founder adds it; members open it through the app once its week has opened. Never a public link.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('week-photos', 'week-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy founder_week_photo_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'week-photos'
  and public.is_founder((select auth.uid()))
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/recipe$'
);
create policy week_photo_read on storage.objects for select to authenticated
using (
  bucket_id = 'week-photos'
  and (
    public.is_founder((select auth.uid()))
    or (
      public.is_member((select auth.uid()))
      and exists (
        select 1 from public.weeks w
        where w.id::text = (storage.foldername(name))[1] and w.opens_at <= now()
      )
    )
  )
);
