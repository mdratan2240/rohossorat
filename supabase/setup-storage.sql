-- রহস্যরাত: নতুন Supabase Storage প্রস্তুতি
-- Run once in the NEW project's SQL Editor.
-- Public visitors can read published media; signed-in users can upload/manage files.
-- No service-role key is used in the website.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('Rohossorat-image', 'Rohossorat-image', true, 5242880,
   array['image/jpeg','image/png','image/webp']),
  ('Rohossorat-audio', 'Rohossorat-audio', true, 20971520,
   array['audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/webm'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Rohossorat public media read" on storage.objects;
create policy "Rohossorat public media read"
on storage.objects for select
to public
using (bucket_id in ('Rohossorat-image', 'Rohossorat-audio'));

drop policy if exists "Rohossorat signed-in media upload" on storage.objects;
create policy "Rohossorat signed-in media upload"
on storage.objects for insert
to authenticated
with check (bucket_id in ('Rohossorat-image', 'Rohossorat-audio'));

drop policy if exists "Rohossorat signed-in media update" on storage.objects;
create policy "Rohossorat signed-in media update"
on storage.objects for update
to authenticated
using (bucket_id in ('Rohossorat-image', 'Rohossorat-audio'))
with check (bucket_id in ('Rohossorat-image', 'Rohossorat-audio'));

drop policy if exists "Rohossorat signed-in media delete" on storage.objects;
create policy "Rohossorat signed-in media delete"
on storage.objects for delete
to authenticated
using (bucket_id in ('Rohossorat-image', 'Rohossorat-audio'));
