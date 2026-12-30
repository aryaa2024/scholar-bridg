-- ============================================================================
-- SCHOLAR BRIDGE - Migrasi 002: Row Level Security (RBAC + IDOR protection)
-- PRINSIP:
--  * Siswa hanya melihat data miliknya sendiri (own)
--  * Penyedia TIDAK bisa melihat applications.status = 'draft'
--  * Guardians mengakses consent via token (RPC security definer), bukan tabel
--  * Admin MFA dicek di API + audit_logs append-only
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardian_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scholarships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scholarship_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moderation_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.provider_orders ENABLE ROW LEVEL SECURITY;

-- Helper: role saat ini tanpa rekursi RLS (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.current_role()
RETURNS user_role LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.own_provider_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.providers WHERE owner_user_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_under_18(p_user_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.student_profiles sp
    WHERE sp.user_id = p_user_id
      AND sp.birth_date IS NOT NULL
      AND (date_part('year', age(sp.birth_date::date)) < 18
           OR (date_part('year', age(sp.birth_date::date)) = 18
               AND date_part('month', age(sp.birth_date::date)) = 0
               AND date_part('day', age(sp.birth_date::date)) = 0
               AND sp.birth_date > (current_date - interval '18 years')::date))
  );
$$;

-- ----------------------------------------------------------------------------
-- users
-- ----------------------------------------------------------------------------
CREATE POLICY users_select_self ON public.users FOR SELECT
USING (id = auth.uid() OR public.current_role() = 'admin');

CREATE POLICY users_update_self ON public.users FOR UPDATE
USING (id = auth.uid())
WITH CHECK (id = auth.uid() AND role = 'student');

-- ----------------------------------------------------------------------------
-- student_profiles (siswa own; admin audit; penyedia TIDAK lihat profil mentah)
-- ----------------------------------------------------------------------------
CREATE POLICY profiles_select_self ON public.student_profiles FOR SELECT
USING (user_id = auth.uid() OR public.current_role() = 'admin');

CREATE POLICY profiles_insert_self ON public.student_profiles FOR INSERT
WITH CHECK (user_id = auth.uid() AND public.current_role() = 'student');

CREATE POLICY profiles_update_self ON public.student_profiles FOR UPDATE
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- guardian_consents (siswa own; wali lewat RPC decide; admin audit)
-- ----------------------------------------------------------------------------
CREATE POLICY consents_select_self ON public.guardian_consents FOR SELECT
USING (student_user_id = auth.uid() OR public.current_role() = 'admin');

CREATE POLICY consents_insert_self ON public.guardian_consents FOR INSERT
WITH CHECK (student_user_id = auth.uid() AND public.current_role() = 'student'
            AND lower(guardian_email) <> lower((SELECT email FROM public.users WHERE id = auth.uid())));

CREATE OR REPLACE FUNCTION public.decide_guardian_consent(p_token TEXT, p_decision TEXT, p_ip TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row public.guardian_consents%ROWTYPE;
  v_hash TEXT := encode(digest(p_token, 'sha256'), 'hex');
  v_status consent_status;
BEGIN
  SELECT * INTO v_row FROM public.guardian_consents WHERE token_hash = v_hash FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid_token'); END IF;
  IF v_row.status <> 'pending' THEN RETURN jsonb_build_object('ok', false, 'reason', 'already_decided'); END IF;
  IF v_row.expires_at < now() THEN
    UPDATE public.guardian_consents SET status = 'expired', updated_at = now() WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', false, 'reason', 'expired');
  END IF;
  IF p_decision NOT IN ('approved','rejected') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_decision');
  END IF;
  v_status := p_decision::consent_status;
  UPDATE public.guardian_consents
     SET status = v_status, decided_at = now(), decided_ip = p_ip, updated_at = now()
   WHERE id = v_row.id;
  INSERT INTO public.notifications (user_id, trigger_type, title, body, link, idempotency_key)
  VALUES (v_row.student_user_id, 'guardian_consent_' || v_status,
          CASE WHEN v_status = 'approved' THEN 'Izin wali disetujui' ELSE 'Izin wali ditolak' END,
          CASE WHEN v_status = 'approved' THEN 'Wali telah menyetujui pemrosesan data Anda. Anda kini bisa mengirim pendaftaran.'
               ELSE 'Wali menolak izin data. Anda dapat mengajukan ulang tautan persetujuan setelah 1 jam.' END,
          '/dashboard', 'consent-' || v_row.id::text || '-' || v_status::text)
  ON CONFLICT (idempotency_key) DO NOTHING;
  INSERT INTO public.audit_logs (actor_user_id, action, target_table, target_id, metadata_json, ip_address)
  VALUES (NULL, 'guardian_consent_decided', 'guardian_consents', v_row.id::text,
          jsonb_build_object('decision', v_status, 'consent_type', v_row.consent_type), p_ip);
  RETURN jsonb_build_object('ok', true, 'status', v_status);
END $$;

-- Helper baca info consent untuk halaman wali (tanpa login)
CREATE OR REPLACE FUNCTION public.get_guardian_consent_by_token(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_row public.guardian_consents%ROWTYPE;
  v_hash TEXT := encode(digest(p_token, 'sha256'), 'hex');
BEGIN
  SELECT * INTO v_row FROM public.guardian_consents WHERE token_hash = v_hash;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'id', v_row.id, 'guardian_email', v_row.guardian_email,
    'guardian_name', v_row.guardian_name, 'status', v_row.status,
    'consent_type', v_row.consent_type, 'expires_at', v_row.expires_at,
    'student_name', (SELECT full_name FROM public.users WHERE id = v_row.student_user_id)
  );
END $$;

-- ----------------------------------------------------------------------------
-- providers & scholarships
-- ----------------------------------------------------------------------------
CREATE POLICY providers_read_all ON public.providers FOR SELECT USING (true);
CREATE POLICY providers_insert_owner ON public.providers FOR INSERT
WITH CHECK (owner_user_id = auth.uid() AND public.current_role() = 'provider');
CREATE POLICY providers_update_owner ON public.providers FOR UPDATE
USING (owner_user_id = auth.uid() OR public.current_role() = 'admin');

CREATE POLICY scholarships_read_public ON public.scholarships FOR SELECT
USING (
  status = 'published' AND EXISTS (
    SELECT 1 FROM public.providers p WHERE p.id = provider_id AND p.verification_status = 'verified'
  )
  OR public.current_role() = 'admin'
  OR provider_id = public.own_provider_id()
);
CREATE POLICY scholarships_insert_provider ON public.scholarships FOR INSERT
WITH CHECK (provider_id = public.own_provider_id() AND public.current_role() = 'provider'
            AND EXISTS (SELECT 1 FROM public.providers p WHERE p.id = provider_id AND p.verification_status = 'verified'));
CREATE POLICY scholarships_update_provider ON public.scholarships FOR UPDATE
USING (provider_id = public.own_provider_id() OR public.current_role() = 'admin');

CREATE POLICY requirements_read ON public.scholarship_requirements FOR SELECT
USING (EXISTS (SELECT 1 FROM public.scholarships s WHERE s.id = scholarship_id));
CREATE POLICY requirements_write_provider ON public.scholarship_requirements FOR ALL
USING (EXISTS (SELECT 1 FROM public.scholarships s WHERE s.id = scholarship_id AND s.provider_id = public.own_provider_id())
       OR public.current_role() = 'admin')
WITH CHECK (EXISTS (SELECT 1 FROM public.scholarships s WHERE s.id = scholarship_id AND s.provider_id = public.own_provider_id())
            OR public.current_role() = 'admin');

-- ----------------------------------------------------------------------------
-- documents (F03): hanya owner; snapshot tidak bisa diubah/dihapus siapa pun
-- ----------------------------------------------------------------------------
CREATE POLICY documents_own_all ON public.documents FOR ALL
USING (owner_user_id = auth.uid() OR public.current_role() = 'admin')
WITH CHECK (owner_user_id = auth.uid() AND public.current_role() = 'student');

CREATE POLICY snapshots_select ON public.document_snapshots FOR SELECT
USING (
  public.current_role() = 'admin'
  OR EXISTS (
    SELECT 1 FROM public.documents d WHERE d.id = source_document_id AND d.owner_user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.application_documents ad
    JOIN public.applications a ON a.id = ad.application_id
    JOIN public.scholarships s ON s.id = a.scholarship_id
    WHERE ad.snapshot_id = document_snapshots.id
      AND a.status <> 'draft'
      AND s.provider_id = public.own_provider_id()
  )
);

-- ----------------------------------------------------------------------------
-- applications: KRITIS -> penyedia TIDAK bisa SELECT draft
-- ----------------------------------------------------------------------------
CREATE POLICY applications_select ON public.applications FOR SELECT
USING (
  student_user_id = auth.uid()
  OR public.current_role() = 'admin'
  OR (status <> 'draft' AND EXISTS (
        SELECT 1 FROM public.scholarships s
        WHERE s.id = scholarship_id AND s.provider_id = public.own_provider_id()
      ))
);

CREATE POLICY applications_insert_student ON public.applications FOR INSERT
WITH CHECK (student_user_id = auth.uid() AND public.current_role() = 'student');

CREATE POLICY applications_update_student ON public.applications FOR UPDATE
USING (student_user_id = auth.uid())
WITH CHECK (student_user_id = auth.uid());

CREATE POLICY applications_update_provider ON public.applications FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM public.scholarships s
  WHERE s.id = scholarship_id AND s.provider_id = public.own_provider_id()
) AND status <> 'draft')
WITH CHECK (status <> 'draft');

CREATE POLICY app_docs_select ON public.application_documents FOR SELECT
USING (
  public.current_role() = 'admin'
  OR EXISTS (SELECT 1 FROM public.applications a WHERE a.id = application_id
             AND (a.student_user_id = auth.uid() OR a.status <> 'draft'
                  AND EXISTS (SELECT 1 FROM public.scholarships s WHERE s.id = a.scholarship_id AND s.provider_id = public.own_provider_id())))
);
CREATE POLICY app_docs_insert_student ON public.application_documents FOR INSERT
WITH CHECK (EXISTS (SELECT 1 FROM public.applications a WHERE a.id = application_id AND a.student_user_id = auth.uid()));
CREATE POLICY app_docs_update_provider ON public.application_documents FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM public.applications a JOIN public.scholarships s ON s.id = a.scholarship_id
  WHERE a.id = application_id AND a.status <> 'draft' AND s.provider_id = public.own_provider_id()
));

-- ----------------------------------------------------------------------------
-- missions / targets / notifications / ai (own only)
-- ----------------------------------------------------------------------------
CREATE POLICY missions_own ON public.user_missions FOR ALL
USING (student_user_id = auth.uid() OR public.current_role() = 'admin')
WITH CHECK (student_user_id = auth.uid() AND public.current_role() = 'student');

CREATE POLICY targets_own ON public.personal_targets FOR ALL
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY notifications_own ON public.notifications FOR SELECT
USING (user_id = auth.uid());
CREATE POLICY notifications_update_own ON public.notifications FOR UPDATE
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY ai_messages_own ON public.ai_messages FOR ALL
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid() AND public.current_role() IN ('student','provider'));

CREATE POLICY ai_usage_own ON public.ai_usage_daily FOR ALL
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

CREATE POLICY provider_messages_own ON public.provider_messages FOR SELECT
USING (sender_user_id = auth.uid() OR public.current_role() = 'admin'
       OR EXISTS (SELECT 1 FROM public.scholarships s WHERE s.id = scholarship_id AND s.provider_id = public.own_provider_id()));
CREATE POLICY provider_messages_insert ON public.provider_messages FOR INSERT
WITH CHECK (sender_user_id = auth.uid() AND public.current_role() IN ('student','provider'));

CREATE POLICY reports_insert ON public.moderation_reports FOR INSERT
WITH CHECK (reporter_user_id = auth.uid());
CREATE POLICY reports_admin ON public.moderation_reports FOR SELECT
USING (public.current_role() = 'admin' OR reporter_user_id = auth.uid());
CREATE POLICY reports_update_admin ON public.moderation_reports FOR UPDATE
USING (public.current_role() = 'admin');

-- audit_logs append-only: SELECT admin, INSERT via RPC/API service role, UPDATE/DELETE dilarang
CREATE POLICY audit_select_admin ON public.audit_logs FOR SELECT
USING (public.current_role() = 'admin');
REVOKE UPDATE, DELETE ON public.audit_logs FROM authenticated, anon;

CREATE POLICY subs_own ON public.student_subscriptions FOR SELECT
USING (student_user_id = auth.uid() OR public.current_role() = 'admin');
CREATE POLICY subs_insert_own ON public.student_subscriptions FOR INSERT
WITH CHECK (student_user_id = auth.uid());

CREATE POLICY orders_provider ON public.provider_orders FOR SELECT
USING (public.current_role() = 'admin' OR EXISTS (SELECT 1 FROM public.providers p WHERE p.id = provider_id AND p.owner_user_id = auth.uid()));
CREATE POLICY orders_insert_provider ON public.provider_orders FOR INSERT
WITH CHECK (EXISTS (SELECT 1 FROM public.providers p WHERE p.id = provider_id AND p.owner_user_id = auth.uid()));
