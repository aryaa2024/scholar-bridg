-- ============================================================================
-- SCHOLAR BRIDGE - Akun Demo untuk Supabase Auth
-- CARA PALING MUDAH (disarankan pemula):
--   Supabase Dashboard -> Authentication -> Users -> Add User (Email + Password)
--   Buat 4 akun berikut dengan password: Demo1234!  (centang Auto Confirm User)
--     1. siswa@demo.scholarbridge.id   (Raka Pratama, < 18 thn, wali pending)
--     2. nadia@demo.scholarbridge.id   (Nadia Putri, 18 thn, unit test F04)
--     3. penyedia@demo.scholarbridge.id (Dina Kartika)
--     4. admin@demo.scholarbridge.id   (Admin Scholar Bridge)
--   Setelah itu jalankan script ini di SQL Editor untuk mengisi peran & profil.
-- ============================================================================

INSERT INTO public.users (id, email, full_name, role, mfa_enabled)
SELECT u.id, u.email,
       CASE u.email
         WHEN 'siswa@demo.scholarbridge.id' THEN 'Raka Pratama'
         WHEN 'nadia@demo.scholarbridge.id' THEN 'Nadia Putri'
         WHEN 'penyedia@demo.scholarbridge.id' THEN 'Dina Kartika (Yayasan Cakrawala)'
         WHEN 'admin@demo.scholarbridge.id' THEN 'Admin Scholar Bridge'
         ELSE split_part(u.email, '@', 1)
       END,
       CASE u.email
         WHEN 'penyedia@demo.scholarbridge.id' THEN 'provider'::user_role
         WHEN 'admin@demo.scholarbridge.id' THEN 'admin'::user_role
         ELSE 'student'::user_role
       END,
       (u.email = 'admin@demo.scholarbridge.id')
FROM auth.users u
WHERE u.email IN (
  'siswa@demo.scholarbridge.id',
  'nadia@demo.scholarbridge.id',
  'penyedia@demo.scholarbridge.id',
  'admin@demo.scholarbridge.id'
)
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  role = EXCLUDED.role,
  mfa_enabled = EXCLUDED.mfa_enabled;

INSERT INTO public.student_profiles (user_id, track, birth_date, school_name, city, avg_score, interests, achievements_json)
SELECT u.id, 'sma_smk'::student_track, '2010-03-15'::date, 'SMAN 8 Jakarta', 'Jakarta Selatan', 84,
       ARRAY['sains','teknologi'],
       '[{"title":"Juara 2 Lomba Fisika Se-Jakarta","category":"sains","year":"2025"}]'::jsonb
FROM public.users u WHERE u.email = 'siswa@demo.scholarbridge.id'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.student_profiles (user_id, track, birth_date, school_name, city, avg_score, interests, achievements_json)
SELECT u.id, 'sma_smk'::student_track, '2008-05-12'::date, 'SMAN 34 Jakarta', 'Jakarta Selatan', 85,
       ARRAY['sains','teknologi','kepemimpinan'],
       '[{"title":"Juara Olimpiade Sains Nasional","category":"sains","year":"2026"}]'::jsonb
FROM public.users u WHERE u.email = 'nadia@demo.scholarbridge.id'
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.providers (owner_user_id, org_name, org_type, verification_status, verified_by, verified_at)
SELECT u.id, 'Yayasan Cakrawala Nusantara', 'yayasan_nirlaba', 'verified',
       (SELECT id FROM public.users WHERE role = 'admin' LIMIT 1), now()
FROM public.users u WHERE u.email = 'penyedia@demo.scholarbridge.id'
ON CONFLICT (owner_user_id) DO NOTHING;

-- Jalankan 004_functions_and_seed.sql SETELAH script ini agar 5 program beasiswa masuk.
