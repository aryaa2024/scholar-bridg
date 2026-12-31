import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { calculateMatch, mandatoryStats, ageFromBirthDate } from '@/lib/matching';

export const runtime = 'edge';

/**
 * API /api/v1 — Kontrak PRD v1.2 (mode Supabase).
 * Autentikasi: Authorization: Bearer <Supabase JWT>
 * RBAC + IDOR dicek di server (selain RLS PostgreSQL di migrasi 002).
 * Error global: { code, message, details }
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const service = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

function ok(data: unknown, status = 200) {
  return NextResponse.json({ data }, { status });
}
function fail(code: string, message: string, status = 400, details?: unknown) {
  return NextResponse.json({ code, message, details }, { status });
}
function admin(): SupabaseClient | null {
  if (!url || !service) return null;
  return createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
}
function userClient(token: string): SupabaseClient | null {
  if (!url || !anon) return null;
  return createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
}
async function auth(req: NextRequest) {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!token) return null;
  const c = userClient(token);
  if (!c) return null;
  const { data, error } = await c.auth.getUser(token);
  if (error || !data.user) return null;
  const db = admin();
  if (!db) return null;
  const { data: profile } = await db.from('users').select('*').eq('id', data.user.id).single();
  return { user: data.user, appUser: profile as Record<string, unknown> | null, token, db };
}
const sha256 = async (text: string) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
};
const uuid = () => crypto.randomUUID();

export async function GET(req: NextRequest, ctx: { params: { path?: string[] } }) {
  const seg = ctx.params.path ?? [];
  const db = admin();
  if (!db) return fail('NOT_CONFIGURED', 'Supabase belum dikonfigurasi di environment.', 503);

  // GET /health
  if (seg[0] === 'health') return ok({ status: 'ok', service: 'scholar-bridge-api', version: '1.2' });

  // GET /scholarships & /scholarships/:id (publik)
  if (seg[0] === 'scholarships') {
    const session = await auth(req);
    const { data: rows, error } = await db.from('scholarships')
      .select('*, providers!inner(org_name, verification_status), scholarship_requirements(*)')
      .eq('status', 'published')
      .eq('providers.verification_status', 'verified')
      .order('deadline_at', { ascending: true });
    if (error) return fail('DB_ERROR', error.message, 500);
    const profile = session
      ? (await db.from('student_profiles').select('*').eq('user_id', session.user.id).maybeSingle()).data
      : null;
    const missions = session
      ? (await db.from('user_missions').select('requirement_id, status').eq('student_user_id', session.user.id)).data ?? []
      : [];

    const enrich = (s: Record<string, any>) => {
      const reqs = s.scholarship_requirements ?? [];
      const stats = mandatoryStats(reqs, missions as any);
      const match = profile
        ? calculateMatch({
            profile: {
              track: profile.track,
              city: profile.city,
              avg_score: profile.avg_score,
              birth_date: profile.birth_date,
              interests: profile.interests ?? [],
              achievements_json: profile.achievements_json ?? [],
            },
            scholarship: {
              track_target: s.track_target,
              location_scope: s.location_scope ?? [],
              min_avg_score: Number(s.min_avg_score ?? 0),
              max_age: s.max_age,
              interest_tags: s.interest_tags ?? [],
              requires_achievement: s.requires_achievement,
              achievement_categories: s.achievement_categories ?? [],
              deadline_at: s.deadline_at,
              verified_updated_at: s.verified_updated_at,
            },
            mandatoryTotal: stats.total,
            mandatoryDone: stats.done,
          })
        : null;
      return { ...s, eligibility_status: match?.eligibility_status ?? null, match_score: match?.match_score ?? null, reasons: match?.reasons ?? [], breakdown: match?.breakdown ?? null };
    };
    if (seg[1]) {
      const row = (rows as Record<string, any>[] | null)?.find((r) => r.id === seg[1]);
      return row ? ok(enrich(row)) : fail('NOT_FOUND', 'Program tidak ditemukan.', 404);
    }
    const page = Math.max(1, Number(req.nextUrl.searchParams.get('page') ?? 1));
    const limit = Math.min(50, Math.max(1, Number(req.nextUrl.searchParams.get('limit') ?? 20)));
    const all = (rows as Record<string, any>[] ?? []).map(enrich);
    return ok({ items: all.slice((page - 1) * limit, page * limit), page, limit, total: all.length });
  }

  const session = await auth(req);
  if (!session) return fail('UNAUTHORIZED', 'Bearer token diperlukan.', 401);
  const { user, appUser, db: supa } = session;
  const role = appUser?.role as string;

  if (seg[0] === 'students' && seg[1] === 'me' && seg[2] === 'profile') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const { data } = await supa.from('student_profiles').select('*').eq('user_id', user.id).maybeSingle();
    return ok(data);
  }
  if (seg[0] === 'documents') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const { data, error } = await supa.from('documents').select('*').eq('owner_user_id', user.id).is('deleted_at', null);
    if (error) return fail('DB_ERROR', error.message, 500);
    const active = data?.length ?? 0;
    return ok({ items: data, quota_max: 20, quota_remaining: 20 - active });
  }
  if (seg[0] === 'applications') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const { data } = await supa.from('applications').select('*, scholarships(title, deadline_at), application_documents(*, document_snapshots(*))').eq('student_user_id', user.id);
    return ok(data ?? []);
  }
  if (seg[0] === 'notifications') {
    const { data } = await supa.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
    return ok(data ?? []);
  }
  if (seg[0] === 'calendar' && seg[1] === 'events') {
    const { data: apps } = await supa.from('applications').select('scholarship_id').eq('student_user_id', user.id);
    const { data: schs } = await supa.from('scholarships').select('id, title, deadline_at, announcement_at').in('id', (apps ?? []).map((a) => a.scholarship_id));
    const { data: targets } = await supa.from('personal_targets').select('*').eq('user_id', user.id);
    return ok({ scholarships: schs ?? [], personal_targets: targets ?? [] });
  }
  if (seg[0] === 'provider' && seg[1] === 'scholarships') {
    if (role !== 'provider') return fail('FORBIDDEN', 'Hanya penyedia.', 403);
    const { data: prov } = await supa.from('providers').select('id').eq('owner_user_id', user.id).single();
    if (!prov) return fail('NO_PROVIDER', 'Akun belum terhubung ke penyedia.', 403);
    const { data } = await supa.from('scholarships').select('*, scholarship_requirements(*)').eq('provider_id', prov.id);
    return ok(data ?? []);
  }
  if (seg[0] === 'provider' && seg[1] === 'scholarships' && seg[3] === 'applicants') {
    if (role !== 'provider') return fail('FORBIDDEN', 'Hanya penyedia.', 403);
    const { data: prov } = await supa.from('providers').select('id').eq('owner_user_id', user.id).single();
    if (!prov) return fail('NO_PROVIDER', 'Akun belum terhubung ke penyedia.', 403);
    // KRITIS: status <> 'draft' (penyedia tidak boleh melihat draf)
    const { data: apps } = await supa.from('applications')
      .select('*, application_documents(*, document_snapshots(*))')
      .eq('scholarship_id', seg[2]).neq('status', 'draft');
    const ids = (apps ?? []).map((a) => a.student_user_id);
    const { data: students } = ids.length ? await supa.from('users').select('id, full_name, email').in('id', ids) : { data: [] };
    const { data: profiles } = ids.length ? await supa.from('student_profiles').select('user_id, school_name, avg_score, city').in('user_id', ids) : { data: [] };
    return ok({ items: apps ?? [], students: students ?? [], profiles: profiles ?? [] });
  }
  if (seg[0] === 'admin' && seg[1] === 'audit-logs') {
    if (role !== 'admin' || !appUser?.mfa_enabled) return fail('MFA_REQUIRED', 'Admin wajib MFA.', 403);
    const { data } = await supa.from('audit_logs').select('*').order('id', { ascending: false }).limit(100);
    return ok(data ?? []);
  }
  if (seg[0] === 'admin' && seg[1] === 'moderation-reports') {
    if (role !== 'admin' || !appUser?.mfa_enabled) return fail('MFA_REQUIRED', 'Admin wajib MFA.', 403);
    const { data } = await supa.from('moderation_reports').select('*').order('created_at', { ascending: false });
    return ok(data ?? []);
  }
  return fail('NOT_FOUND', 'Endpoint tidak ditemukan.', 404);
}

export async function POST(req: NextRequest, ctx: { params: { path?: string[] } }) {
  const seg = ctx.params.path ?? [];
  const db = admin();
  if (!db) return fail('NOT_CONFIGURED', 'Supabase belum dikonfigurasi.', 503);
  const body = await req.json().catch(() => ({}));

  // POST /auth/register
  if (seg[0] === 'auth' && seg[1] === 'register') {
    const { email, password, full_name, track = 'sma_smk', birth_date = null } = body;
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
    if (error) return fail('AUTH_ERROR', error.message, 400);
    await db.from('users').insert({ id: data.user.id, email, full_name, role: 'student', auth_provider: 'email' });
    await db.from('student_profiles').insert({ user_id: data.user.id, track, birth_date });
    await db.from('audit_logs').insert({ actor_user_id: data.user.id, action: 'auth_signup_completed', target_table: 'users', target_id: data.user.id, metadata_json: { role: 'student' } });
    return ok({ user: { id: data.user.id, email, role: 'student' } }, 201);
  }
  // POST /auth/login
  if (seg[0] === 'auth' && seg[1] === 'login') {
    const { email, password } = body;
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) return fail('AUTH_ERROR', error.message, 401);
    const { data: u } = await db.from('users').select('id, email, full_name, role, mfa_enabled').eq('id', data.user.id).single();
    return ok({ access_token: data.session?.access_token, user: u });
  }

  const session = await auth(req);
  if (!session) return fail('UNAUTHORIZED', 'Bearer token diperlukan.', 401);
  const { user, appUser, db: supa } = session;
  const role = appUser?.role as string;

  // PATCH /students/me/profile (POST dipakai untuk kompatibilitas demo)
  if (seg[0] === 'students' && seg[1] === 'me' && seg[2] === 'profile') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const { data, error } = await supa.from('student_profiles').update(body).eq('user_id', user.id).select().single();
    if (error) return fail('DB_ERROR', error.message, 500);
    return ok(data);
  }

  // POST /consents/guardian/request — token SHA-256, anti self-email, cooldown 1 jam, maks 3/24 jam
  if (seg[0] === 'consents' && seg[1] === 'guardian' && seg[2] === 'request') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const { guardian_email, guardian_name, consent_type = 'data_usage' } = body;
    if (String(guardian_email).toLowerCase() === String(appUser?.email).toLowerCase())
      return fail('SELF_EMAIL', 'Email wali tidak boleh sama dengan email siswa.', 400);
    const { data: last } = await supa.from('guardian_consents').select('*').eq('student_user_id', user.id)
      .order('created_at', { ascending: false }).limit(3);
    const recent = last ?? [];
    if (recent.length >= 3 && Date.now() - new Date(recent[0].created_at).getTime() < 86400000)
      return fail('RATE_LIMIT', 'Maksimal 3 pengajuan per 24 jam.', 429);
    if (recent[0] && Date.now() - new Date(recent[0].created_at).getTime() < 3600000)
      return fail('COOLDOWN', 'Tunggu 1 jam sebelum mengirim ulang.', 429);
    const token = uuid() + uuid();
    const { data, error } = await supa.from('guardian_consents').insert({
      student_user_id: user.id, guardian_email, guardian_name, consent_type,
      token_hash: await sha256(token),
    }).select().single();
    if (error) return fail('DB_ERROR', error.message, 500);
    // Demo UAS: token ditampilkan di layar (simulasi email wali)
    return ok({ id: data.id, demo_guardian_link: `/izin-wali/${token}`, expires_at: data.expires_at }, 201);
  }
  // POST /consents/guardian/:token/decide (wali tanpa login, RPC SECURITY DEFINER)
  if (seg[0] === 'consents' && seg[1] === 'guardian' && seg[3] === 'decide') {
    const { data, error } = await supa.rpc('decide_guardian_consent', {
      p_token: seg[2], p_decision: body.decision, p_ip: req.headers.get('x-forwarded-for'),
    });
    if (error) return fail('RPC_ERROR', error.message, 500);
    return ok(data);
  }

  // POST /documents/upload-url -> signed URL ke quarantine bucket privat
  if (seg[0] === 'documents' && seg[1] === 'upload-url') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const { file_name, mime_type, doc_category } = body;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(mime_type))
      return fail('INVALID_MIME', 'Format harus PDF/JPG/PNG.', 400);
    const { count } = await supa.from('documents').select('id', { count: 'exact' }).eq('owner_user_id', user.id).is('deleted_at', null);
    if ((count ?? 0) >= 20) return fail('QUOTA', 'Maksimal 20 berkas aktif.', 400);
    const key = `${user.id}/${uuid()}`;
    const { data, error } = await supa.storage.from('document-quarantine').createSignedUploadUrl(key);
    if (error) return fail('STORAGE_ERROR', error.message, 500);
    return ok({ storage_key: key, signed_url: data.signedUrl, token: data.token, doc_category, file_name });
  }
  // POST /documents/:id/ocr-confirm
  if (seg[0] === 'documents' && seg[2] === 'ocr-confirm') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const { avg_score, school_name, semester } = body;
    const { data, error } = await supa.from('documents').update({
      ocr_status: 'confirmed', ocr_extracted_json: { avg_score, school_name, semester }, ocr_confirmed_at: new Date().toISOString(),
    }).eq('id', seg[1]).eq('owner_user_id', user.id).select().single();
    if (error) return fail('DB_ERROR', error.message, 404);
    if (avg_score !== undefined) await supa.from('student_profiles').update({ avg_score }).eq('user_id', user.id);
    if (school_name) await supa.from('student_profiles').update({ school_name }).eq('user_id', user.id);
    return ok(data);
  }

  // POST /scholarships/:id/missions/start
  if (seg[0] === 'scholarships' && seg[2] === 'missions' && seg[3] === 'start') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const sid = seg[1];
    const { data: reqs } = await supa.from('scholarship_requirements').select('id').eq('scholarship_id', sid);
    const rows = (reqs ?? []).map((r) => ({ student_user_id: user.id, scholarship_id: sid, requirement_id: r.id }));
    if (rows.length) await supa.from('user_missions').upsert(rows, { onConflict: 'student_user_id,requirement_id', ignoreDuplicates: true });
    const { data: sch } = await supa.from('scholarships').select('registration_mode').eq('id', sid).single();
    await supa.from('applications').upsert({
      student_user_id: user.id, scholarship_id: sid,
      registration_mode_snapshot: sch?.registration_mode ?? 'internal',
      idempotency_key: uuid(),
    }, { onConflict: 'student_user_id,scholarship_id', ignoreDuplicates: true });
    await supa.from('audit_logs').insert({ actor_user_id: user.id, action: 'mission_started', target_table: 'scholarships', target_id: sid });
    return ok({ started: rows.length });
  }
  // PATCH /missions/:id (POST kompatibel)
  if (seg[0] === 'missions' && seg[1]) {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const { data } = await supa.from('user_missions').update(body).eq('id', seg[1]).eq('student_user_id', user.id).select().single();
    return ok(data);
  }

  // POST /applications — Idempotency-Key, cek usia/F14, SNAPSHOT berkas immutable
  if (seg[0] === 'applications') {
    if (role !== 'student') return fail('FORBIDDEN', 'Hanya siswa.', 403);
    const idem = req.headers.get('idempotency-key') ?? body.idempotency_key ?? uuid();
    const { scholarship_id, mode } = body;
    const { data: sch } = await supa.from('scholarships').select('*').eq('id', scholarship_id).single();
    if (!sch || sch.status !== 'published') return fail('INVALID_PROGRAM', 'Program tidak dibuka.', 400);
    if (new Date(sch.deadline_at).getTime() < Date.now()) return fail('DEADLINE_PASSED', 'Tenggat berlalu.', 400);
    const { data: prof } = await supa.from('student_profiles').select('*').eq('user_id', user.id).single();
    let linkedMissions: { requirement_id: string; linked_document_id: string | null }[] = [];
    if (mode === 'internal') {
      const age = ageFromBirthDate(prof?.birth_date ?? null);
      if (age !== null && age < 18) {
        const { data: consents } = await supa.from('guardian_consents').select('status, expires_at')
          .eq('student_user_id', user.id).eq('status', 'approved').gt('expires_at', new Date().toISOString());
        if (!consents?.length) return fail('GUARDIAN_REQUIRED', 'Siswa < 18 tahun wajib izin wali (F14) sebelum mengirim.', 403);
      }
      const { data: reqs } = await supa.from('scholarship_requirements').select('id, is_mandatory').eq('scholarship_id', scholarship_id).eq('is_mandatory', true);
      const { data: missions } = await supa.from('user_missions').select('requirement_id, status, linked_document_id')
        .eq('student_user_id', user.id).eq('scholarship_id', scholarship_id);
      const stats = mandatoryStats(reqs ?? [], missions ?? []);
      if (stats.done < stats.total) return fail('MISSING_REQUIREMENTS', `Syarat wajib selesai ${stats.done}/${stats.total}.`, 400);
      linkedMissions = (missions ?? []).filter((x) => x.status === 'done' && x.linked_document_id);
    }
    const { data: app, error } = await supa.from('applications').upsert({
      student_user_id: user.id, scholarship_id, registration_mode_snapshot: mode,
      status: mode === 'internal' ? 'submitted' : 'external_marked_submitted',
      consent_shared_at: mode === 'internal' ? new Date().toISOString() : null,
      submitted_at: new Date().toISOString(), idempotency_key: idem,
    }, { onConflict: 'student_user_id,scholarship_id' }).select().single();
    if (error) return fail('DB_ERROR', error.message, 500);

    // SNAPSHOT: salinan immutable berkas yang dikirim (brankas boleh diubah/hapus kemudian)
    for (const m of linkedMissions) {
      const { data: doc } = await supa.from('documents').select('*').eq('id', m.linked_document_id!).is('deleted_at', null).single();
      if (!doc) continue;
      const key = `snapshots/${user.id}/${uuid()}-${doc.file_name}`;
      const { error: cpErr } = await supa.storage.from('document-vault').copy(doc.storage_key, key);
      if (cpErr) return fail('SNAPSHOT_ERROR', cpErr.message, 500);
      const { data: snap } = await supa.from('document_snapshots').insert({
        source_document_id: doc.id, snapshot_storage_key: key,
        sha256_checksum: doc.sha256_checksum, mime_type: doc.mime_type, file_name: doc.file_name,
      }).select().single();
      await supa.from('application_documents').insert({
        application_id: app.id, document_id: doc.id, snapshot_id: snap.id, requirement_id: m.requirement_id,
      });
    }
    await supa.from('audit_logs').insert({ actor_user_id: user.id, action: 'application_submitted', target_table: 'applications', target_id: app.id, metadata_json: { scholarship_id, mode } });
    return ok(app, 201);
  }

  // POST /ai/chat — kuota 10 pesan/hari WIB + wajib citations
  if (seg[0] === 'ai' && seg[1] === 'chat') {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
    const { data: usage } = await supa.from('ai_usage_daily').select('message_count').eq('user_id', user.id).eq('usage_date', today).maybeSingle();
    if ((usage?.message_count ?? 0) >= 10) return fail('QUOTA', 'Kuota 10 pesan/hari habis.', 429);
    const { data: progs } = await supa.from('scholarships')
      .select('id, title, summary, description, official_url, deadline_at, min_avg_score, scholarship_requirements(title)')
      .eq('status', 'published').limit(5);
    const q = String(body.question ?? '').toLowerCase();
    const citations = (progs ?? []).slice(0, 2).map((p) => ({ scholarship_id: p.id, title: p.title, official_url: p.official_url }));
    let answer = 'Pertanyaan di luar data program aktif. Silakan kunjungi situs resmi penyedia atau buka Katalog Beasiswa.';
    if (q.includes('syarat')) {
      answer = 'Syarat berdasarkan data program aktif:\n' + (progs ?? []).map((p) => `• ${p.title}: ${(p.scholarship_requirements ?? []).map((r: any) => r.title).join('; ')}`).join('\n');
    } else if (q.includes('tenggat') || q.includes('deadline')) {
      answer = 'Tenggat pendaftaran:\n' + (progs ?? []).map((p) => `• ${p.title}: ${new Date(p.deadline_at).toLocaleDateString('id-ID')}`).join('\n');
    } else if ((progs ?? []).length) {
      answer = 'Berikut ringkasan program aktif di Scholar Bridge:\n' + (progs ?? []).map((p) => `• ${p.title}: ${p.summary}`).join('\n');
    }
    await supa.from('ai_messages').insert([
      { user_id: user.id, role: 'user', content: body.question },
      { user_id: user.id, role: 'assistant', content: answer, citations_json: citations },
    ]);
    await supa.from('ai_usage_daily').upsert({ user_id: user.id, usage_date: today, message_count: (usage?.message_count ?? 0) + 1 }, { onConflict: 'user_id,usage_date' });
    return ok({ answer, citations });
  }

  // POST /provider/scholarships & /provider/scholarships/:id/requirements
  if (seg[0] === 'provider' && seg[1] === 'scholarships') {
    if (role !== 'provider') return fail('FORBIDDEN', 'Hanya penyedia.', 403);
    const { data: prov } = await supa.from('providers').select('id, verification_status').eq('owner_user_id', user.id).single();
    if (prov?.verification_status !== 'verified') return fail('UNVERIFIED', 'Penyedia belum terverifikasi.', 403);
    if (seg[2] && seg[3] === 'requirements') {
      const { data } = await supa.from('scholarship_requirements').insert({ scholarship_id: seg[2], ...body }).select().single();
      await supa.from('audit_logs').insert({ actor_user_id: user.id, action: 'requirement_added', target_table: 'scholarship_requirements', target_id: data.id });
      return ok(data, 201);
    }
    const { data } = await supa.from('scholarships').insert({ provider_id: prov.id, ...body }).select().single();
    await supa.from('audit_logs').insert({ actor_user_id: user.id, action: 'scholarship_created', target_table: 'scholarships', target_id: data.id });
    return ok(data, 201);
  }

  // PATCH /notifications/:id/read
  if (seg[0] === 'notifications' && seg[1] && seg[2] === 'read') {
    const { data } = await supa.from('notifications').update({ read_at: new Date().toISOString() })
      .eq('id', seg[1]).eq('user_id', user.id).select().single();
    return ok(data);
  }
  // POST /personal-targets
  if (seg[0] === 'personal-targets') {
    const { data } = await supa.from('personal_targets').insert({ user_id: user.id, ...body }).select().single();
    return ok(data, 201);
  }
  // PATCH /provider/applications/:id/status & /documents/:docId
  if (seg[0] === 'provider' && seg[1] === 'applications' && seg[3] === 'status') {
    if (role !== 'provider') return fail('FORBIDDEN', 'Hanya penyedia.', 403);
    const status = body.status;
    if (!['in_review', 'needs_revision', 'interview', 'accepted', 'rejected'].includes(status))
      return fail('INVALID_STATUS', 'Status tidak diizinkan.', 400);
    if (status === 'needs_revision' && !body.reviewer_note?.trim())
      return fail('NOTE_REQUIRED', 'Catatan revisi wajib diisi.', 400);
    const { data: app } = await supa.from('applications').select('id, status, scholarship_id, student_user_id').eq('id', seg[2]).single();
    if (!app || app.status === 'draft') return fail('DRAFT_BLOCKED', 'Draf tidak dapat diakses penyedia.', 403);
    const { data: prov } = await supa.from('providers').select('id').eq('owner_user_id', user.id).single();
    const { data: sch } = await supa.from('scholarships').select('provider_id').eq('id', app.scholarship_id).single();
    if (sch?.provider_id !== prov?.id) return fail('FORBIDDEN', 'Bukan program Anda.', 403);
    const { data } = await supa.from('applications').update({ status, reviewer_note: body.reviewer_note ?? null }).eq('id', app.id).select().single();
    await supa.from('notifications').insert({
      user_id: app.student_user_id, channel: 'in_app', trigger_type: `application_${status}`,
      title: `Update status: ${status}`,
      body: body.reviewer_note || `Status lamaran berubah menjadi ${status}.`,
      link: '/pendaftaran', idempotency_key: uuid(),
    });
    await supa.from('audit_logs').insert({ actor_user_id: user.id, action: 'application_status_changed', target_table: 'applications', target_id: app.id, metadata_json: { status } });
    return ok(data);
  }
  if (seg[0] === 'provider' && seg[1] === 'applications' && seg[3] === 'documents' && seg[5]) {
    if (role !== 'provider') return fail('FORBIDDEN', 'Hanya penyedia.', 403);
    const { data } = await supa.from('application_documents')
      .update({ review_status: body.review_status, reviewer_comment: body.reviewer_comment ?? null })
      .eq('id', seg[5]).select().single();
    return ok(data);
  }

  // POST /admin/providers/:id/verify & /admin/scholarships/:id/suspend (MFA wajib)
  if (seg[0] === 'admin') {
    if (role !== 'admin' || !appUser?.mfa_enabled) return fail('MFA_REQUIRED', 'Admin wajib MFA.', 403);
    if (seg[1] === 'providers' && seg[3] === 'verify') {
      const { data } = await supa.from('providers').update({ verification_status: body.decision, verified_by: user.id, verified_at: new Date().toISOString() }).eq('id', seg[2]).select().single();
      await supa.from('audit_logs').insert({ actor_user_id: user.id, action: `provider_${body.decision}`, target_table: 'providers', target_id: seg[2], metadata_json: body });
      return ok(data);
    }
    if (seg[1] === 'scholarships' && seg[3] === 'suspend') {
      const { data } = await supa.from('scholarships').update({ status: 'suspended' }).eq('id', seg[2]).select().single();
      await supa.from('audit_logs').insert({ actor_user_id: user.id, action: 'scholarship_suspended', target_table: 'scholarships', target_id: seg[2] });
      return ok(data);
    }
  }
  return fail('NOT_FOUND', 'Endpoint tidak ditemukan.', 404);
}

export async function PATCH(req: NextRequest, ctx: { params: { path?: string[] } }) {
  // PATCH mengarah ke handler POST untuk endpoint yang kompatibel
  return POST(req, ctx);
}

export async function DELETE(req: NextRequest, ctx: { params: { path?: string[] } }) {
  const seg = ctx.params.path ?? [];
  const session = await auth(req);
  if (!session) return fail('UNAUTHORIZED', 'Bearer token diperlukan.', 401);
  const { user, db } = session;
  if (seg[0] === 'documents' && seg[1]) {
    const { data } = await db.from('documents').update({ deleted_at: new Date().toISOString() })
      .eq('id', seg[1]).eq('owner_user_id', user.id).select().single();
    return ok(data);
  }
  return fail('NOT_FOUND', 'Endpoint tidak ditemukan.', 404);
}
