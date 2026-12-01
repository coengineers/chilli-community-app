-- Epic 2, The challenge: members post a photo with a few words.
-- Photos are private files shared between members only: never a public link, the base app's 2 MB limit,
-- and only JPG, PNG or WebP. Each photo lives at <week>/<member>/<post> and is read only through its post.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('challenge-photos', 'challenge-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy member_photo_read on storage.objects for select to authenticated
using (
  bucket_id = 'challenge-photos'
  and public.is_member((select auth.uid()))
  and exists (select 1 from public.challenge_posts p where p.photo_path = name)
);
create policy member_photo_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'challenge-photos'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and public.is_member((select auth.uid()))
);

-- A member posts as themselves only (the member is never taken from the request), on a week that has opened.
grant insert (id, week_id, caption, photo_path, photo_type) on public.challenge_posts to authenticated;
create policy member_posts_insert on public.challenge_posts for insert to authenticated
with check (
  (select auth.uid()) = author_id
  and public.is_member((select auth.uid()))
  and exists (select 1 from public.weeks w where w.id = week_id and w.opens_at <= now())
);
