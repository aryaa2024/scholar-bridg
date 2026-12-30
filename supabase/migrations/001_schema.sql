-- ============================================================================
-- SCHOLAR BRIDGE - PRD v1.2 & Blueprint Teknis
-- Migrasi 001: Skema PostgreSQL lengkap (UUID, enum, constraint, index)
-- Jalankan di Supabase SQL Editor secara berurutan: 001 -> 002 -> 003 -> 004
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- ENUM (kode Inggris di DB/API, label Indonesia di UI)
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('student', 'provider', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE student_track AS ENUM ('smp', 'sma_smk');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE consent_type AS ENUM ('data_usage', 'payment');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE consent_status AS ENUM ('pending', 'approved', 'rejected', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE verification_status AS ENUM ('pending', 'verified', 'rejected', 'suspended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE org_type AS ENUM ('yayasan_nirlaba', 'perusahaan', 'pemerintah', 'komunitas');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE scholarship_status AS ENUM ('draft', 'published', 'suspended', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE registration_mode AS ENUM ('internal', 'external');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE application_status AS ENUM (
    'draft', 'submitted', 'in_review', 'needs_revision',
    'interview', 'accepted', 'rejected', 'withdrawn', 'expired',
    'external_marked_submitted'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE requirement_type AS ENUM ('document', 'essay', 'score', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE mission_status AS ENUM ('todo', 'in_review', 'needs_revision', 'done');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE scan_status AS ENUM ('quarantine', 'clean', 'infected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE ocr_status AS ENUM ('not_started', 'draft', 'confirmed', 'manual', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- 1. users (Supabase Auth: auth.users dipakai untuk login; tabel ini profil role)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid() REFERENCES auth.users(id) ON DELETE CASCADE,
  email              TEXT NOT NULL UNIQUE,
  full_name          TEXT NOT NULL,
  role               user_role NOT NULL DEFAULT 'student',
  auth_provider      TEXT NOT NULL DEFAULT 'email',
  google_sub         TEXT UNIQUE,
  password_hash      TEXT,
  mfa_enabled        BOOLEAN NOT NULL DEFAULT false,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at         TIMESTAMPTZ
);

-- ----------------------------------------------------------------------------
-- 2. student_profiles (F01, F11a, input F04)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_profiles (
  user_id                UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  track                  student_track NOT NULL DEFAULT 'sma_smk',
  is_gap_year            BOOLEAN NOT NULL DEFAULT false,
  birth_date             DATE,
  school_name            TEXT,
  province               TEXT DEFAULT 'DKI Jakarta',
  city                   TEXT,
  avg_score              NUMERIC(5,2) CHECK (avg_score IS NULL OR avg_score BETWEEN 0 AND 100),
  score_scale            NUMERIC(5,2) NOT NULL DEFAULT 100,
  interests              TEXT[] NOT NULL DEFAULT '{}',
  achievements_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
  avatar_config_json     JSONB NOT NULL DEFAULT '{"skin":"#F6C89F","hair":"#2B2118","shirt":"#1D4ED8","accessory":"none","bg":"#EFF6FF"}'::jsonb,
  wa_opt_in              BOOLEAN NOT NULL DEFAULT false,
  profile_completion_pct INTEGER NOT NULL DEFAULT 0 CHECK (profile_completion_pct BETWEEN 0 AND 100),
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_student_profiles_interests ON public.student_profiles USING GIN (interests);

-- Fungsi hitung kelengkapan profil: 20% per komponen (jenjang, sekolah, nilai, minat, prestasi)
CREATE OR REPLACE FUNCTION public.calc_profile_completion(p public.student_profiles)
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$
  SELECT (
    CASE WHEN p.track IS NOT NULL THEN 20 ELSE 0 END +
    CASE WHEN p.school_name IS NOT NULL AND p.school_name <> '' THEN 20 ELSE 0 END +
    CASE WHEN p.avg_score IS NOT NULL THEN 20 ELSE 0 END +
    CASE WHEN cardinality(p.interests) > 0 THEN 20 ELSE 0 END +
    CASE WHEN jsonb_array_length(p.achievements_json) > 0 THEN 20 ELSE 0 END
  )::integer;
$$;

CREATE OR REPLACE FUNCTION public.tg_profile_completion()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.profile_completion_pct := public.calc_profile_completion(NEW);
  NEW.updated_at := now();
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_profile_completion ON public.student_profiles;
CREATE TRIGGER trg_profile_completion BEFORE INSERT OR UPDATE ON public.student_profiles
FOR EACH ROW EXECUTE FUNCTION public.tg_profile_completion();

-- ----------------------------------------------------------------------------
-- 3. guardian_consents (F14, token SHA-256, anti self-email, cooldown)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.guardian_consents (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  consent_type    consent_type NOT NULL DEFAULT 'data_usage',
  guardian_email  TEXT NOT NULL,
  guardian_name   TEXT,
  token_hash      TEXT NOT NULL UNIQUE,
  status          consent_status NOT NULL DEFAULT 'pending',
  resend_count    INTEGER NOT NULL DEFAULT 0 CHECK (resend_count <= 3),
  expires_at      TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  decided_at      TIMESTAMPTZ,
  decided_ip      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_not_self_email CHECK (lower(guardian_email) <> lower((SELECT email FROM public.users u WHERE u.id = student_user_id)))
);
CREATE INDEX IF NOT EXISTS idx_guardian_consents_student ON public.guardian_consents(student_user_id, status);

-- ----------------------------------------------------------------------------
-- 4. providers & scholarships (F02, F08, F15)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.providers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id       UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  org_name            TEXT NOT NULL,
  org_type            org_type NOT NULL DEFAULT 'perusahaan',
  legal_doc_key       TEXT,
  verification_status verification_status NOT NULL DEFAULT 'pending',
  verified_by         UUID REFERENCES public.users(id),
  verified_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.scholarships (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id              UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  title                    TEXT NOT NULL,
  summary                  TEXT NOT NULL DEFAULT '',
  description              TEXT NOT NULL DEFAULT '',
  track_target             student_track NOT NULL,
  category                 TEXT NOT NULL DEFAULT 'prestasi',
  registration_mode        registration_mode NOT NULL DEFAULT 'internal',
  official_url             TEXT,
  location_scope           TEXT[] NOT NULL DEFAULT '{}',
  interest_tags            TEXT[] NOT NULL DEFAULT '{}',
  requires_achievement     BOOLEAN NOT NULL DEFAULT false,
  achievement_categories   TEXT[] NOT NULL DEFAULT '{}',
  min_avg_score            NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (min_avg_score BETWEEN 0 AND 100),
  max_age                  INTEGER CHECK (max_age IS NULL OR max_age BETWEEN 10 AND 60),
  quota_applicants         INTEGER,
  deadline_at              TIMESTAMPTZ NOT NULL,
  announcement_at          TIMESTAMPTZ,
  benefits                 TEXT[] NOT NULL DEFAULT '{}',
  timeline_json            JSONB NOT NULL DEFAULT '[]'::jsonb,
  status                   scholarship_status NOT NULL DEFAULT 'draft',
  ragged_indexed_at        TIMESTAMPTZ,
  verified_updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_scholarships_catalog ON public.scholarships(track_target, status, deadline_at);
CREATE INDEX IF NOT EXISTS idx_scholarships_tags ON public.scholarships USING GIN (interest_tags);

CREATE TABLE IF NOT EXISTS public.scholarship_requirements (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id   UUID NOT NULL REFERENCES public.scholarships(id) ON DELETE CASCADE,
  title            TEXT NOT NULL,
  req_type         requirement_type NOT NULL DEFAULT 'document',
  doc_category     TEXT,
  is_mandatory     BOOLEAN NOT NULL DEFAULT true,
  is_hard_filter   BOOLEAN NOT NULL DEFAULT false,
  sort_order       INTEGER NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_requirements_scholarship ON public.scholarship_requirements(scholarship_id, sort_order);

-- ----------------------------------------------------------------------------
-- 5. documents / snapshot / applications (F03, F07, immutability)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.documents (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  doc_category        TEXT NOT NULL,
  file_name           TEXT NOT NULL,
  storage_key         TEXT NOT NULL,
  mime_type           TEXT NOT NULL,
  file_size_bytes     BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 5242880),
  sha256_checksum     TEXT NOT NULL,
  scan_status         scan_status NOT NULL DEFAULT 'quarantine',
  ocr_status          ocr_status NOT NULL DEFAULT 'not_started',
  ocr_extracted_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
  ocr_confirmed_at    TIMESTAMPTZ,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_documents_owner ON public.documents(owner_user_id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.document_snapshots (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_document_id    UUID NOT NULL REFERENCES public.documents(id),
  snapshot_storage_key  TEXT NOT NULL,
  sha256_checksum       TEXT NOT NULL,
  mime_type             TEXT NOT NULL,
  file_name             TEXT NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.applications (
  id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_user_id             UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  scholarship_id              UUID NOT NULL REFERENCES public.scholarships(id) ON DELETE CASCADE,
  registration_mode_snapshot  registration_mode NOT NULL,
  status                      application_status NOT NULL DEFAULT 'draft',
  consent_shared_at           TIMESTAMPTZ,
  submitted_at                TIMESTAMPTZ,
  reviewer_note               TEXT,
  idempotency_key             TEXT,
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_application UNIQUE (student_user_id, scholarship_id),
  CONSTRAINT chk_revision_note CHECK (status <> 'needs_revision' OR (reviewer_note IS NOT NULL AND length(trim(reviewer_note)) > 0))
);
CREATE INDEX IF NOT EXISTS idx_applications_student ON public.applications(student_user_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_scholarship ON public.applications(scholarship_id, status);

CREATE TABLE IF NOT EXISTS public.application_documents (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id     UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  document_id        UUID NOT NULL REFERENCES public.documents(id),
  snapshot_id        UUID NOT NULL REFERENCES public.document_snapshots(id),
  requirement_id     UUID REFERENCES public.scholarship_requirements(id),
  review_status      TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','valid','needs_revision')),
  reviewer_comment   TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 6. missions, targets, notifications (F05, F06)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_missions (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_user_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  scholarship_id       UUID NOT NULL REFERENCES public.scholarships(id) ON DELETE CASCADE,
  requirement_id       UUID NOT NULL REFERENCES public.scholarship_requirements(id) ON DELETE CASCADE,
  linked_document_id   UUID REFERENCES public.documents(id),
  essay_draft_text     TEXT,
  status               mission_status NOT NULL DEFAULT 'todo',
  reviewer_note        TEXT,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_mission UNIQUE (student_user_id, requirement_id)
);
CREATE INDEX IF NOT EXISTS idx_missions_student ON public.user_missions(student_user_id, scholarship_id);

CREATE TABLE IF NOT EXISTS public.personal_targets (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  target_date DATE NOT NULL,
  done        BOOLEAN NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  channel         TEXT NOT NULL DEFAULT 'in_app',
  trigger_type    TEXT NOT NULL,
  title           TEXT NOT NULL,
  body            TEXT NOT NULL,
  link            TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  scheduled_for   TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at         TIMESTAMPTZ,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, status, scheduled_for);

-- ----------------------------------------------------------------------------
-- 7. AI chat (F09), provider chat (F10), moderation, audit (F15), billing
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content         TEXT NOT NULL,
  citations_json  JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_usage_daily (
  user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  usage_date  DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Jakarta')::date,
  message_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_date)
);

CREATE TABLE IF NOT EXISTS public.provider_messages (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scholarship_id  UUID NOT NULL REFERENCES public.scholarships(id) ON DELETE CASCADE,
  sender_user_id  UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  body            TEXT NOT NULL,
  pii_flag        BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.moderation_reports (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_type     TEXT NOT NULL CHECK (target_type IN ('program','message')),
  target_id       UUID NOT NULL,
  reason          TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'open',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id             BIGSERIAL PRIMARY KEY,
  actor_user_id  UUID REFERENCES public.users(id),
  action         TEXT NOT NULL,
  target_table   TEXT,
  target_id      TEXT,
  metadata_json  JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address     TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.student_subscriptions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_user_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan                TEXT NOT NULL,
  price_idr           INTEGER NOT NULL,
  guardian_consent_id UUID REFERENCES public.guardian_consents(id),
  payment_ref         TEXT,
  status              TEXT NOT NULL DEFAULT 'pending',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.provider_orders (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id       UUID NOT NULL REFERENCES public.providers(id) ON DELETE CASCADE,
  plan              TEXT NOT NULL,
  discount_pct      INTEGER NOT NULL DEFAULT 0,
  final_price_idr   INTEGER NOT NULL,
  invoice_number    TEXT NOT NULL UNIQUE,
  status            TEXT NOT NULL DEFAULT 'unpaid',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
