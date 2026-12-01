-- Epic 2, The challenge: a member removes their own post, and its photo and chillies go with it.
-- Nobody removes someone else's post through the app.
grant delete on public.challenge_posts to authenticated;
create policy own_posts_delete on public.challenge_posts for delete to authenticated
using ((select auth.uid()) = author_id and public.is_member((select auth.uid())));
-- A member can reach their own photos, so a removed post's photo can be removed too.
create policy own_photo_read on storage.objects for select to authenticated
using (
  bucket_id = 'challenge-photos'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);
create policy own_photo_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'challenge-photos'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);
