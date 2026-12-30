-- ============================================================================
-- SCHOLAR BRIDGE - Migrasi 004: Fungsi F04 (deterministik), notifikasi, seed 5 program
-- ============================================================================

-- ----------------------------------------------------------------------------
-- F04: Hard Filter + Rumus Skor (persis Bagian 4 PRD v1.2)
--  S = Sakademik(35) + Slokasi_jenjang(20) + Ssyarat_wajib(25) + Sminat_prestasi(20)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_match(
  p_profile public.student_profiles,
  p_scholarship public.scholarships,
  p_mandatory_done INTEGER,
  p_mandatory_total INTEGER
)
RETURNS JSONB LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_age NUMERIC;
  v_eligibility TEXT := 'eligible';
  v_reasons TEXT[] := '{}';
  v_academic NUMERIC := 0;
  v_track_loc NUMERIC := 0;
  v_req NUMERIC := 0;
  v_interest NUMERIC := 0;
  v_achievement NUMERIC := 0;
  v_score NUMERIC;
  v_min NUMERIC := COALESCE(p_scholarship.min_avg_score, 0);
  v_track_match BOOLEAN;
  v_loc_match BOOLEAN;
BEGIN
  -- Usia dari birth_date
  IF p_profile.birth_date IS NOT NULL THEN
    v_age := date_part('year', age(p_profile.birth_date::date));
  END IF;

  v_track_match := (p_profile.track::text = p_scholarship.track_target::text);
  v_loc_match := (p_profile.city IS NOT NULL AND p_scholarship.location_scope && ARRAY[p_profile.city]);

  -- Tahap 1: Hard Filter
  IF NOT v_track_match THEN
    v_eligibility := 'ineligible';
    v_reasons := array_append(v_reasons, 'Jenjang tidak sesuai');
  END IF;
  IF v_min > 0 AND p_profile.avg_score IS NULL THEN
    IF v_eligibility = 'eligible' THEN v_eligibility := 'incomplete_profile'; END IF;
    v_reasons := array_append(v_reasons, 'Lengkapi Nilai untuk Cek Kelayakan');
  ELSIF v_min > 0 AND p_profile.avg_score < v_min THEN
    IF p_profile.avg_score >= v_min - 3 THEN
      IF v_eligibility = 'eligible' THEN v_eligibility := 'near_eligible'; END IF;
      v_reasons := array_append(v_reasons, 'Nilai kurang dari syarat minimal (selisih ≤ 3 poin)');
    ELSE
      v_eligibility := 'ineligible';
      v_reasons := array_append(v_reasons, 'Nilai di bawah syarat minimal');
    END IF;
  END IF;
  IF cardinality(p_scholarship.location_scope) > 0 AND NOT v_loc_match THEN
    IF v_eligibility = 'eligible' THEN v_eligibility := 'ineligible'; END IF;
    v_reasons := array_append(v_reasons, 'Lokasi tidak tercakup');
  END IF;
  IF p_scholarship.max_age IS NOT NULL AND v_age IS NOT NULL AND v_age > p_scholarship.max_age THEN
    v_eligibility := 'ineligible';
    v_reasons := array_append(v_reasons, 'Melebihi batas usia');
  END IF;

  -- Komponen 1: Nilai Akademik (35)
  IF v_min = 0 OR p_profile.avg_score >= v_min THEN
    v_academic := 35;
  ELSIF p_profile.avg_score IS NOT NULL AND p_profile.avg_score >= v_min - 3 THEN
    v_academic := 15;
  ELSE
    v_academic := 0;
  END IF;

  -- Komponen 2: Jenjang & Lokasi (20)
  v_track_loc := (CASE WHEN v_track_match THEN 10 ELSE 0 END) + (CASE WHEN v_loc_match THEN 10 ELSE 0 END);

  -- Komponen 3: Kesiapan Syarat Wajib (25)
  IF p_mandatory_total = 0 THEN
    v_req := 25;
  ELSE
    v_req := (p_mandatory_done::numeric / p_mandatory_total::numeric) * 25;
  END IF;

  -- Komponen 4: Minat & Prestasi (0-10 + 0-10)
  IF cardinality(p_scholarship.interest_tags) = 0
     OR cardinality(p_profile.interests ∩ p_scholarship.interest_tags) > 0 THEN
    v_interest := 10;
  ELSIF 'umum' = ANY(p_scholarship.interest_tags) THEN
    v_interest := 5;
  ELSE
    v_interest := 0;
  END IF;

  IF p_scholarship.requires_achievement THEN
    IF jsonb_array_length(p_profile.achievements_json) > 0
       AND (cardinality(p_scholarship.achievement_categories) = 0
            OR EXISTS (
              SELECT 1 FROM jsonb_array_elements(p_profile.achievements_json) a
              WHERE a->>'category' = ANY(p_scholarship.achievement_categories)
            )) THEN
      v_achievement := 10;
    ELSE
      v_achievement := 0;
    END IF;
  ELSE
    v_achievement := 5;
  END IF;

  v_score := round(v_academic + v_track_loc + v_req + v_interest + v_achievement);
  RETURN jsonb_build_object(
    'eligibility_status', v_eligibility,
    'match_score', v_score::integer,
    'reasons', to_jsonb(v_reasons),
    'breakdown', jsonb_build_object(
      'academic', v_academic, 'track_location', v_track_loc,
      'mandatory', v_req, 'interest', v_interest, 'achievement', v_achievement
    )
  );
END $$;

-- ----------------------------------------------------------------------------
-- Trigger: saat syarat baru ditambahkan, buat misi untuk pendaftar draft + notif
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.tg_new_requirement_missions()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.user_missions (student_user_id, scholarship_id, requirement_id, status)
  SELECT a.student_user_id, a.scholarship_id, NEW.id, 'todo'
  FROM public.applications a
  WHERE a.scholarship_id = NEW.scholarship_id AND a.status = 'draft'
  ON CONFLICT (student_user_id, requirement_id) DO NOTHING;

  INSERT INTO public.notifications (user_id, trigger_type, title, body, link, idempotency_key)
  SELECT a.student_user_id, 'requirement_added', 'Ada syarat baru',
         'Penyedia menambahkan syarat baru: ' || NEW.title, '/misi',
         'req-' || NEW.id::text || '-' || a.student_user_id::text
  FROM public.applications a
  WHERE a.scholarship_id = NEW.scholarship_id AND a.status = 'draft'
  ON CONFLICT (idempotency_key) DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_new_requirement_missions ON public.scholarship_requirements;
CREATE TRIGGER trg_new_requirement_missions AFTER INSERT ON public.scholarship_requirements
FOR EACH ROW EXECUTE FUNCTION public.tg_new_requirement_missions();

-- ----------------------------------------------------------------------------
-- SEED: 5 program beasiswa Jakarta (dijalankan setelah akun demo dibuat, lihat README)
-- Akun demo: siswa@demo.scholarbridge.id / penyedia@demo.scholarbridge.id / admin@demo.scholarbridge.id
-- Password sama untuk semua: Demo1234!
-- ============================================================================
DO $$
DECLARE
  v_provider UUID;
  v_s1 UUID := gen_random_uuid();
  v_s2 UUID := gen_random_uuid();
  v_s3 UUID := gen_random_uuid();
  v_s4 UUID := gen_random_uuid();
  v_s5 UUID := gen_random_uuid();
BEGIN
  SELECT id INTO v_provider FROM public.providers WHERE org_name = 'Yayasan Cakrawala Nusantara';
  IF v_provider IS NULL THEN RETURN; END IF;

  INSERT INTO public.scholarships (id, provider_id, title, summary, description, track_target, category,
      registration_mode, official_url, location_scope, interest_tags, requires_achievement,
      achievement_categories, min_avg_score, max_age, quota_applicants, deadline_at, announcement_at,
      benefits, timeline_json, status, verified_updated_at)
  VALUES
  (v_s1, v_provider, 'Beasiswa Cakrawala SMA Jakarta',
   'Beasiswa prestasi untuk siswa SMA/SMK kelas 10–12 di Jakarta dengan pembiayaan pendidikan hingga kuliah.',
   'Beasiswa Cakrawala terbuka bagi siswa SMA/SMK di DKI Jakarta. Seleksi berbasis nilai rapor, prestasi, dan motivasi. Pemenang mendapatkan dukungan biaya pendidikan serta pendampingan karier.',
   'sma_smk', 'prestasi', 'internal', 'https://cakrawala.example.org',
   ARRAY['Jakarta Pusat','Jakarta Selatan','Jakarta Barat','Jakarta Timur','Jakarta Utara','Jakarta Selatan'],
   ARRAY['akademik','sains','teknologi','kepemimpinan'], true,
   ARRAY['akademik','sains','olahraga','seni'], 85, 19, 50,
   now() + interval '21 days', now() + interval '45 days',
   ARRAY['Bebas SPP 3 tahun','Uang saku Rp750.000/bulan','Laptop & pendampingan karier'],
   '[{"label":"Pendaftaran","date_offset":21},{"label":"Seleksi berkas","date_offset":14},{"label":"Wawancara","date_offset":7},{"label":"Pengumuman","date_offset":-45}]'::jsonb,
   'published', now()),

  (v_s2, v_provider, 'Beasiswa Lintas SMP Jakarta',
   'Dukungan biaya dan bimbingan belajar untuk siswa SMP berprestasi di Jakarta.',
   'Program ini mendampingi siswa SMP menuju SMA/SMK unggulan lewat beasiswa, mentoring, dan pengayaan literasi.',
   'smp', 'prestasi', 'internal', 'https://cakrawala.example.org/lintas-smp',
   ARRAY['Jakarta Pusat','Jakarta Barat','Jakarta Selatan'],
   ARRAY['akademik','literasi','sains'], false, ARRAY[]::text[], 80, 16, 40,
   now() + interval '14 days', now() + interval '30 days',
   ARRAY['Bebas SPP SMP','Bimbingan belajar gratis','Paket buku'],
   '[]'::jsonb, 'published', now()),

  (v_s3, v_provider, 'Beasiswa KJP Plus Lanjutan',
   'Bantuan pendidikan Pemprov DKI Jakarta untuk siswa SMA/SMK dari keluarga penerima manfaat.',
   'Informasi dan pendampingan pengajuan KJP Plus lanjutan bagi siswa yang terdaftar di sekolah Jakarta. Pendaftaran dicatat sebagai jalur eksternal.',
   'sma_smk', 'bantuan', 'external', 'https://kjp.jakarta.go.id',
   ARRAY['Jakarta Pusat','Jakarta Selatan','Jakarta Barat','Jakarta Timur','Jakarta Utara','Kepulauan Seribu'],
   ARRAY['umum'], false, ARRAY[]::text[], 0, 21, NULL,
   now() + interval '10 days', now() + interval '40 days',
   ARRAY['Bantuan biaya pendidikan','Bantuan perlengkapan sekolah'],
   '[]'::jsonb, 'published', now()),

  (v_s4, v_provider, 'Beasiswa Teknologi Muda DKI',
   'Program pengembangan minat teknologi dan coding untuk siswa SMA/SMK Jakarta.',
   'Fokus pada siswa yang memiliki ketertarikan teknologi, robotika, atau pengembangan perangkat lunak. Meliputi kelas intensif dan hibah proyek.',
   'sma_smk', 'minat', 'internal', 'https://cakrawala.example.org/teknologi',
   ARRAY['Jakarta Selatan','Jakarta Timur','Jakarta Utara'],
   ARRAY['teknologi','sains','coding'], true,
   ARRAY['teknologi','sains'], 78, 19, 30,
   now() + interval '30 days', now() + interval '55 days',
   ARRAY['Kelas coding intensif','Hibah proyek Rp5.000.000','Mentor industri'],
   '[]'::jsonb, 'published', now()),

  (v_s5, v_provider, 'Beasiswa Budaya & Kepemimpinan Jakarta',
   'Apresiasi bagi siswa SMP/SMA yang aktif di kegiatan seni, budaya, dan kepemimpinan sekolah.',
   'Mendorong peran aktif siswa dalam pelestarian budaya Betawi dan kepemimpinan positif di lingkungan sekolah.',
   'sma_smk', 'prestasi', 'internal', 'https://cakrawala.example.org/budaya',
   ARRAY['Jakarta Pusat','Jakarta Selatan','Jakarta Barat','Jakarta Timur','Jakarta Utara','Kepulauan Seribu'],
   ARRAY['seni','kepemimpinan','budaya'], true,
   ARRAY['seni','kepemimpinan'], 75, 20, 25,
   now() + interval '45 days', now() + interval '70 days',
   ARRAY['Beasiswa pelatihan seni','Uang saku','Sertifikat kompetensi'],
   '[]'::jsonb, 'published', now())
  ON CONFLICT (id) DO NOTHING;

  -- Syarat Beasiswa Cakrawala (4 wajib -> unit test Nadia: 2/4 selesai = 12,5)
  INSERT INTO public.scholarship_requirements (scholarship_id, title, req_type, doc_category, is_mandatory, sort_order) VALUES
  (v_s1, 'Rapor semester terakhir (nilai minimal 85)', 'document', 'rapor', true, 1),
  (v_s1, 'Surat rekomendasi dari kepala sekolah', 'document', 'rekomendasi', true, 2),
  (v_s1, 'Esai motivasi (maks. 500 kata)', 'essay', NULL, true, 3),
  (v_s1, 'Sertifikat prestasi akademik / lomba', 'document', 'prestasi', true, 4),
  (v_s1, 'Kartu Keluarga', 'document', 'kk', false, 5)
  ON CONFLICT DO NOTHING;

  INSERT INTO public.scholarship_requirements (scholarship_id, title, req_type, doc_category, is_mandatory, sort_order) VALUES
  (v_s2, 'Rapor SMP terakhir', 'document', 'rapor', true, 1),
  (v_s2, 'Surat rekomendasi wali kelas', 'document', 'rekomendasi', true, 2),
  (v_s3, 'Kartu KJP / KIP', 'document', 'kartu_bantuan', true, 1),
  (v_s4, 'Portofolio proyek teknologi', 'document', 'portofolio', true, 1),
  (v_s4, 'Rapor SMA/SMK', 'document', 'rapor', true, 2),
  (v_s5, 'Sertifikat kegiatan seni/kepemimpinan', 'document', 'prestasi', true, 1)
  ON CONFLICT DO NOTHING;
END $$;
