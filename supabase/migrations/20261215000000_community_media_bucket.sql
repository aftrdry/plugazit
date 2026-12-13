-- Community post attachments (images / audio uploaded from the post editor).
-- Public bucket: files are read through their public URL. No SELECT policy, so nobody can list the bucket.
-- Signed-in users can only write and delete under their own folder: <auth.uid()>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-media', 'community-media', true, 20971520,
  array[
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/ogg',
    'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/flac', 'audio/x-flac'
  ]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "community_media_insert_own_folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'community-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "community_media_delete_own_folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'community-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
