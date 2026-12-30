-- ============================================================================
-- SCHOLAR BRIDGE - Migrasi 003: Supabase Storage (privat, kuota, verifikasi)
-- Bucket:
--   document-quarantine  -> upload awal, tidak bisa diakses publik
--   document-vault       -> berkas aktif yang sudah lolos scan
--   document-snapshots   -> salinan immutable untuk review penyedia
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('document-quarantine', 'document-quarantine', false, 5242880, ARRAY['application/pdf','image/jpeg','image/png']),
  ('document-vault', 'document-vault', false, 5242880, ARRAY['application/pdf','image/jpeg','image/png']),
  ('document-snapshots', 'document-snapshots', false, 5242880, ARRAY['application/pdf','image/jpeg','image/png'])
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: path = <user_id>/<uuid>.<ext>
CREATE POLICY "owner_upload_quarantine" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'document-quarantine'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND public.current_role() = 'student'
);

CREATE POLICY "owner_read_quarantine" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'document-quarantine' AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE POLICY "owner_upload_vault" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'document-vault'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND public.current_role() = 'student'
);

CREATE POLICY "owner_read_vault" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'document-vault'
  AND ((storage.foldername(name))[1] = auth.uid()::text OR public.current_role() = 'admin')
);

CREATE POLICY "owner_delete_vault" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'document-vault' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Snapshot hanya bisa dibaca siswa owner / provider lewat signed URL / admin.
-- Tidak ada policy INSERT/UPDATE/DELETE untuk authenticated: hanya service_role (Edge Function) yang menulis.
CREATE POLICY "snapshot_read" ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'document-snapshots'
  AND (public.current_role() = 'admin' OR (storage.foldername(name))[1] = auth.uid()::text)
);
