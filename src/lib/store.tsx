'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createSeedState, DEMO_PASSWORD } from './seed';
import { ageFromBirthDate, calcProfileCompletion, calculateMatch, mandatoryStats } from './matching';
import type {
  Application,
  ApplicationStatus,
  AuditLog,
  AvatarConfig,
  ConsentStatus,
  DBState,
  DocumentItem,
  GuardianConsent,
  MissionStatus,
  ModerationReport,
  NotificationItem,
  PersonalTarget,
  Role,
  Scholarship,
  ScholarshipRequirement,
  StudentProfile,
  Track,
  UserAccount,
} from './types';

const STORAGE_KEY = 'scholar-bridge-demo-v1';
const SESSION_KEY = 'scholar-bridge-session-v1';

export class BizError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BizError';
  }
}

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
const nowIso = () => new Date().toISOString();
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toISOString();

function appendAudit(state: DBState, actor: string | null, action: string, table: string, targetId: string, meta: Record<string, unknown> = {}): AuditLog[] {
  const maxId = state.audit_logs.reduce((m, a) => Math.max(m, a.id), 0);
  return [
    ...state.audit_logs,
    { id: maxId + 1, actor_user_id: actor, action, target_table: table, target_id: targetId, metadata_json: meta, created_at: nowIso() },
  ];
}

function pushNotification(
  state: DBState,
  userId: string,
  trigger: string,
  title: string,
  body: string,
  link: string,
  key: string
): NotificationItem[] {
  if (state.notifications.some((n) => n.idempotency_key === key)) return state.notifications;
  return [
    {
      id: uid('n'),
      user_id: userId,
      trigger_type: trigger,
      title,
      body,
      link,
      idempotency_key: key,
      scheduled_for: nowIso(),
      read_at: null,
    },
    ...state.notifications,
  ];
}

/** Validasi magic bytes PDF / JPG / PNG (bukan hanya ekstensi). */
export function validateMagicBytes(bytes: Uint8Array, mime: string): boolean {
  const sig = (arr: number[]) => arr.every((b, i) => bytes[i] === b);
  if (mime === 'application/pdf') return sig([0x25, 0x50, 0x44, 0x46]); // %PDF
  if (mime === 'image/jpeg') return sig([0xff, 0xd8, 0xff]);
  if (mime === 'image/png') return sig([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return false;
}

interface StoreCtx {
  db: DBState;
  currentUser: UserAccount | null;
  login: (email: string, password: string) => void;
  register: (fullName: string, email: string, password: string, track: Track, birthDate: string) => void;
  logout: () => void;
  // F01 / F11a
  updateProfile: (patch: Partial<StudentProfile>) => void;
  updateAvatar: (cfg: AvatarConfig) => void;
  // F03
  uploadDocument: (file: File, category: string) => Promise<DocumentItem>;
  confirmOcr: (docId: string, values: { avg_score?: number; school_name?: string; semester?: string }) => void;
  deleteDocument: (docId: string) => void;
  // F05
  startMissions: (scholarshipId: string) => void;
  updateMission: (missionId: string, patch: { status?: MissionStatus; linked_document_id?: string | null; essay_draft_text?: string }) => void;
  // F07
  submitApplication: (scholarshipId: string, mode: 'internal' | 'external', idempotencyKey?: string) => Application;
  // F14
  requestGuardianConsent: (guardianEmail: string, guardianName: string, consentType?: 'data_usage' | 'payment') => GuardianConsent;
  resendGuardianConsent: (consentId: string) => void;
  decideGuardianConsent: (token: string, decision: 'approved' | 'rejected') => { ok: boolean; reason?: string };
  // F06
  markNotificationRead: (id: string) => void;
  addTarget: (title: string, targetDate: string) => void;
  toggleTarget: (id: string) => void;
  deleteTarget: (id: string) => void;
  ensureReminders: () => void;
  // F09
  askChatbot: (question: string) => { answer: string; citations: { scholarship_id: string; title: string; official_url: string }[] };
  // F08
  createScholarship: (input: Partial<Scholarship>) => Scholarship;
  updateScholarship: (id: string, patch: Partial<Scholarship>) => void;
  addRequirement: (scholarshipId: string, title: string, isMandatory: boolean, docCategory: string | null) => void;
  updateApplicationStatus: (appId: string, status: ApplicationStatus, note?: string) => void;
  reviewApplicationDocument: (appDocId: string, status: 'valid' | 'needs_revision', comment: string) => void;
  // F15
  verifyProvider: (providerId: string, decision: 'verified' | 'rejected') => void;
  suspendScholarship: (scholarshipId: string) => void;
  reportContent: (targetType: 'program' | 'message', targetId: string, reason: string) => void;
  resolveReport: (reportId: string, status: 'resolved' | 'dismissed') => void;
  resetDemo: () => void;
}

const StoreContext = createContext<StoreCtx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  // Render pertama harus identik dengan SSR agar tidak terjadi hydration mismatch;
  // localStorage dimuat setelah mount (useEffect).
  const [db, setDb] = useState<DBState>(() => createSeedState());
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) setDb(JSON.parse(raw) as DBState);
      setSessionId(window.localStorage.getItem(SESSION_KEY));
    } catch {
      setSessionId(null);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }, [db, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    if (sessionId) window.localStorage.setItem(SESSION_KEY, sessionId);
    else window.localStorage.removeItem(SESSION_KEY);
  }, [sessionId, hydrated]);

  const currentUser = useMemo(() => db.users.find((u) => u.id === sessionId) ?? null, [db.users, sessionId]);

  const mutate = useCallback((fn: (prev: DBState) => DBState) => setDb((prev) => fn(prev)), []);

  const ensureReminders = useCallback(() => {
    mutate((prev) => {
      if (!sessionId) return prev;
      const userApps = prev.applications.filter(
        (a) => a.student_user_id === sessionId && a.status !== 'withdrawn' && a.status !== 'expired'
      );
      let notifications = prev.notifications;
      for (const app of userApps) {
        const sch = prev.scholarships.find((s) => s.id === app.scholarship_id);
        if (!sch) continue;
        const daysLeft = Math.ceil((new Date(sch.deadline_at).getTime() - Date.now()) / 86400000);
        for (const h of [7, 3, 1]) {
          if (daysLeft === h) {
            notifications = pushNotification(
              { ...prev, notifications },
              sessionId,
              `deadline_h${h}`,
              `Pengingat H-${h}: ${sch.title}`,
              `Tenggat pendaftaran ${h} hari lagi. Pastikan berkas dan pengajuan Anda sudah selesai.`,
              '/pendaftaran',
              `deadline-${app.id}-h${h}`
            );
          }
        }
      }
      return notifications === prev.notifications ? prev : { ...prev, notifications };
    });
  }, [mutate, sessionId]);

  useEffect(() => {
    if (sessionId) ensureReminders();
  }, [sessionId, ensureReminders, db.applications, db.scholarships]);

  const login = useCallback((email: string, password: string) => {
    if (password !== DEMO_PASSWORD) throw new BizError('Kata sandi salah. Password demo: Demo1234!');
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) throw new BizError('Email tidak ditemukan. Gunakan akun demo yang tersedia di halaman masuk.');
    setSessionId(user.id);
  }, [db.users]);

  const register = useCallback((fullName: string, email: string, password: string, track: Track, birthDate: string) => {
    if (password.length < 6) throw new BizError('Kata sandi minimal 6 karakter.');
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new BizError('Format email tidak valid.');
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) throw new BizError('Email sudah terdaftar.');
    const id = uid('u');
    mutate((prev) => ({
      ...prev,
      users: [...prev.users, { id, email: cleanEmail, full_name: fullName.trim(), role: 'student', mfa_enabled: false }],
      profiles: [
        ...prev.profiles,
        {
          user_id: id,
          track,
          is_gap_year: false,
          birth_date: birthDate || null,
          school_name: '',
          province: 'DKI Jakarta',
          city: '',
          avg_score: null,
          interests: [],
          achievements_json: [],
          avatar_config_json: { skin: '#FCE5D4', hair: '#2A1E17', shirt: track === 'smp' ? '#0E8F5B' : '#0D47E1', accessory: 'glasses', bg: track === 'smp' ? '#FFD014' : '#FF6D5E', hairStyle: track === 'smp' ? 'spiky' : 'bob' },
          profile_completion_pct: 0,
        },
      ],
      audit_logs: appendAudit(prev, id, 'auth_signup_completed', 'users', id, { role: 'student' }),
    }));
    setSessionId(id);
  }, [db.users, mutate]);

  const logout = useCallback(() => setSessionId(null), []);

  const updateProfile = useCallback((patch: Partial<StudentProfile>) => {
    if (!sessionId) return;
    mutate((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => {
        if (p.user_id !== sessionId) return p;
        const next = { ...p, ...patch };
        // Normalisasi skala 0-100 bila pengguna memasukkan skala 10
        if (patch.avg_score !== undefined && patch.avg_score !== null && patch.avg_score <= 10) {
          next.avg_score = patch.avg_score * 10;
        }
        next.profile_completion_pct = calcProfileCompletion(next);
        return next;
      }),
    }));
  }, [mutate, sessionId]);

  const updateAvatar = useCallback((cfg: AvatarConfig) => {
    if (!sessionId) return;
    mutate((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => (p.user_id === sessionId ? { ...p, avatar_config_json: cfg } : p)),
    }));
  }, [mutate, sessionId]);

  const uploadDocument = useCallback(async (file: File, category: string): Promise<DocumentItem> => {
    if (!sessionId) throw new BizError('Silakan masuk terlebih dahulu.');
    if (file.size > 5242880) throw new BizError('Ukuran berkas maksimal 5 MB.');
    const allowed = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!allowed.includes(file.type)) throw new BizError('Format harus PDF, JPG, atau PNG.');
    const buffer = new Uint8Array(await file.arrayBuffer());
    if (!validateMagicBytes(buffer, file.type)) throw new BizError('Isi berkas tidak sesuai format (validasi magic bytes gagal).');
    const active = db.documents.filter((d) => d.owner_user_id === sessionId && !d.deleted_at).length;
    if (active >= 20) throw new BizError('Batas 20 berkas aktif per akun tercapai.');
    // Simulasi antivirus async -> langsung clean (demo)
    const item: DocumentItem = {
      id: uid('d'),
      owner_user_id: sessionId,
      doc_category: category,
      file_name: file.name,
      mime_type: file.type,
      file_size_bytes: file.size,
      sha256_checksum: `demo-sha256-${Math.random().toString(16).slice(2, 14)}`,
      scan_status: 'clean',
      ocr_status: category === 'rapor' ? 'draft' : 'not_started',
      ocr_extracted_json: category === 'rapor' ? { avg_score: 84, school_name: 'SMAN 8 Jakarta', semester: '5' } : {},
      created_at: nowIso(),
      deleted_at: null,
    };
    mutate((prev) => ({
      ...prev,
      documents: [item, ...prev.documents],
      audit_logs: appendAudit(prev, sessionId, 'document_uploaded', 'documents', item.id, { doc_category: category, mime_type: file.type }),
    }));
    return item;
  }, [db.documents, mutate, sessionId]);

  const confirmOcr = useCallback((docId: string, values: { avg_score?: number; school_name?: string; semester?: string }) => {
    if (!sessionId) return;
    mutate((prev) => {
      const documents = prev.documents.map((d) =>
        d.id === docId && d.owner_user_id === sessionId
          ? { ...d, ocr_status: 'confirmed' as const, ocr_extracted_json: values }
          : d
      );
      const doc = documents.find((d) => d.id === docId);
      const profiles = prev.profiles.map((p) => {
        if (p.user_id !== sessionId || !doc) return p;
        const next = { ...p };
        if (values.avg_score !== undefined) next.avg_score = values.avg_score;
        if (values.school_name) next.school_name = values.school_name;
        next.profile_completion_pct = calcProfileCompletion(next);
        return next;
      });
      return {
        ...prev,
        documents,
        profiles,
        audit_logs: appendAudit(prev, sessionId, 'ocr_confirmed', 'documents', docId, { doc_category: doc?.doc_category ?? '' }),
      };
    });
  }, [mutate, sessionId]);

  const deleteDocument = useCallback((docId: string) => {
    if (!sessionId) return;
    mutate((prev) => ({
      ...prev,
      documents: prev.documents.map((d) => (d.id === docId && d.owner_user_id === sessionId ? { ...d, deleted_at: nowIso() } : d)),
    }));
  }, [mutate, sessionId]);

  const startMissions = useCallback((scholarshipId: string) => {
    if (!sessionId) return;
    mutate((prev) => {
      const reqs = prev.requirements.filter((r) => r.scholarship_id === scholarshipId);
      const missions = [...prev.missions];
      for (const r of reqs) {
        if (!missions.some((m) => m.student_user_id === sessionId && m.requirement_id === r.id)) {
          missions.push({
            id: uid('m'),
            student_user_id: sessionId,
            scholarship_id: scholarshipId,
            requirement_id: r.id,
            linked_document_id: null,
            essay_draft_text: '',
            status: 'todo',
            reviewer_note: null,
          });
        }
      }
      const sch = prev.scholarships.find((s) => s.id === scholarshipId);
      if (!prev.applications.some((a) => a.student_user_id === sessionId && a.scholarship_id === scholarshipId)) {
        return {
          ...prev,
          missions,
          applications: [
            ...prev.applications,
            {
              id: uid('app'),
              student_user_id: sessionId,
              scholarship_id: scholarshipId,
              registration_mode_snapshot: sch?.registration_mode ?? 'internal',
              status: 'draft',
              consent_shared_at: null,
              submitted_at: null,
              reviewer_note: null,
              idempotency_key: uid('idem'),
              created_at: nowIso(),
            },
          ],
          audit_logs: appendAudit(prev, sessionId, 'mission_started', 'scholarships', scholarshipId),
        };
      }
      return { ...prev, missions };
    });
  }, [mutate, sessionId]);

  const updateMission = useCallback((missionId: string, patch: { status?: MissionStatus; linked_document_id?: string | null; essay_draft_text?: string }) => {
    if (!sessionId) return;
    mutate((prev) => ({
      ...prev,
      missions: prev.missions.map((m) => (m.id === missionId && m.student_user_id === sessionId ? { ...m, ...patch } : m)),
    }));
  }, [mutate, sessionId]);

  const submitApplication = useCallback((scholarshipId: string, mode: 'internal' | 'external', idempotencyKey?: string): Application => {
    if (!sessionId) throw new BizError('Silakan masuk terlebih dahulu.');
    const key = idempotencyKey || uid('idem');
    const existing = db.applications.find((a) => a.student_user_id === sessionId && a.scholarship_id === scholarshipId);
    if (existing && (existing.status !== 'draft' || existing.idempotency_key === key)) {
      if (existing.status !== 'draft') throw new BizError('Lamaran untuk program ini sudah dikirim.');
    }
    const profile = db.profiles.find((p) => p.user_id === sessionId);
    const sch = db.scholarships.find((s) => s.id === scholarshipId);
    if (!sch) throw new BizError('Program tidak ditemukan.');
    if (sch.status !== 'published') throw new BizError('Program tidak sedang dibuka.');
    if (new Date(sch.deadline_at).getTime() < Date.now()) throw new BizError('Tenggat pendaftaran sudah berlalu.');
    if (mode === 'internal') {
      const age = ageFromBirthDate(profile?.birth_date ?? null);
      if (age !== null && age < 18) {
        const approved = db.consents.some(
          (c) => c.student_user_id === sessionId && c.status === 'approved' && (c.expires_at === '' || new Date(c.expires_at) > new Date())
        );
        if (!approved) {
          throw new BizError('Siswa di bawah 18 tahun belum bisa mengirim pendaftaran. Minta wali menyetujui izin data terlebih dahulu (F14).');
        }
      }
      const reqs = db.requirements.filter((r) => r.scholarship_id === scholarshipId && r.is_mandatory);
      const myMissions = db.missions.filter((m) => m.student_user_id === sessionId && m.scholarship_id === scholarshipId);
      const stats = mandatoryStats(reqs, myMissions);
      const unlinked = reqs.filter((r) => !myMissions.some((m) => m.requirement_id === r.id && m.status === 'done'));
      if (unlinked.length > 0) {
        throw new BizError(`Masih ada ${unlinked.length} syarat wajib yang belum selesai: ${unlinked.slice(0, 2).map((r) => r.title).join(', ')}.`);
      }
      if (stats.done < stats.total) throw new BizError('Lengkapi semua misi syarat wajib sebelum mengirim.');
    }

    const appId = existing?.id ?? uid('app');
    const app: Application = {
      id: appId,
      student_user_id: sessionId,
      scholarship_id: scholarshipId,
      registration_mode_snapshot: mode,
      status: mode === 'external' ? 'external_marked_submitted' : 'submitted',
      consent_shared_at: mode === 'internal' ? nowIso() : null,
      submitted_at: nowIso(),
      reviewer_note: null,
      idempotency_key: key,
      created_at: existing?.created_at ?? nowIso(),
    };

    mutate((prev) => {
      let snapshots = prev.snapshots;
      let appDocs = prev.application_documents;
      if (mode === 'internal') {
        // SNAPSHOT: salinan immutable berkas yang ditautkan ke misi selesai
        const myMissions = prev.missions.filter((m) => m.student_user_id === sessionId && m.scholarship_id === scholarshipId && m.linked_document_id);
        for (const m of myMissions) {
          const doc = prev.documents.find((d) => d.id === m.linked_document_id && !d.deleted_at);
          if (!doc) continue;
          const snapId = uid('snap');
          snapshots = [
            ...snapshots,
            {
              id: snapId,
              source_document_id: doc.id,
              snapshot_storage_key: `document-snapshots/${sessionId}/${snapId}-${doc.file_name}`,
              sha256_checksum: doc.sha256_checksum,
              mime_type: doc.mime_type,
              file_name: doc.file_name,
              created_at: nowIso(),
            },
          ];
          appDocs = [
            ...appDocs,
            {
              id: uid('ad'),
              application_id: appId,
              document_id: doc.id,
              snapshot_id: snapId,
              requirement_id: m.requirement_id,
              review_status: 'pending',
              reviewer_comment: null,
            },
          ];
        }
      }
      return {
        ...prev,
        applications: existing ? prev.applications.map((a) => (a.id === existing.id ? app : a)) : [...prev.applications, app],
        snapshots,
        application_documents: appDocs,
        audit_logs: appendAudit(prev, sessionId, 'application_submitted', 'applications', appId, { scholarship_id: scholarshipId, mode }),
      };
    });
    return app;
  }, [db.applications, db.consents, db.missions, db.profiles, db.requirements, db.scholarships, mutate, sessionId]);

  const requestGuardianConsent = useCallback((guardianEmail: string, guardianName: string, consentType: 'data_usage' | 'payment' = 'data_usage'): GuardianConsent => {
    if (!sessionId) throw new BizError('Silakan masuk terlebih dahulu.');
    const user = db.users.find((u) => u.id === sessionId);
    const clean = guardianEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new BizError('Format email wali tidak valid.');
    if (user && clean === user.email.toLowerCase()) throw new BizError('Email wali tidak boleh sama dengan email siswa (F14).');
    const last = db.consents
      .filter((c) => c.student_user_id === sessionId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
    if (last) {
      const hourAgo = Date.now() - 3600000;
      const last24h = db.consents.filter((c) => c.student_user_id === sessionId && new Date(c.created_at).getTime() > Date.now() - 86400000);
      if (last24h.length >= 3) throw new BizError('Maksimal 3 kali pengajuan izin wali per 24 jam.');
      if (new Date(last.created_at).getTime() > hourAgo) {
        const mins = Math.ceil((new Date(last.created_at).getTime() + 3600000 - Date.now()) / 60000);
        throw new BizError(`Tunggu ${mins} menit sebelum mengirim ulang tautan (cooldown 1 jam).`);
      }
    }
    const item: GuardianConsent = {
      id: uid('consent'),
      student_user_id: sessionId,
      consent_type: consentType,
      guardian_email: clean,
      guardian_name: guardianName.trim() || 'Orang Tua / Wali',
      token: uid('token-wali'),
      status: 'pending',
      resend_count: 0,
      expires_at: inDays(7),
      decided_at: null,
      created_at: nowIso(),
    };
    mutate((prev) => ({
      ...prev,
      consents: [item, ...prev.consents],
      notifications: pushNotification(prev, sessionId, 'guardian_consent_requested', 'Tautan izin wali dibuat', `Tautan simulasi email dikirim ke ${clean}. Bagikan tautan ke wali untuk disetujui.`, '/profil', `consent-request-${item.id}`),
    }));
    return item;
  }, [db.consents, db.users, mutate, sessionId]);

  const resendGuardianConsent = useCallback((consentId: string) => {
    if (!sessionId) return;
    const c = db.consents.find((x) => x.id === consentId && x.student_user_id === sessionId);
    if (!c) throw new BizError('Data izin tidak ditemukan.');
    if (c.status === 'approved') throw new BizError('Izin sudah disetujui.');
    if (c.resend_count >= 3) throw new BizError('Batas pengiriman ulang (maks. 3×) tercapai.');
    if (Date.now() - new Date(c.created_at).getTime() < 3600000) throw new BizError('Cooldown 1 jam belum selesai.');
    mutate((prev) => ({
      ...prev,
      consents: prev.consents.map((x) => (x.id === consentId ? { ...x, resend_count: x.resend_count + 1, expires_at: inDays(7) } : x)),
    }));
  }, [db.consents, mutate, sessionId]);

  const decideGuardianConsent = useCallback((token: string, decision: 'approved' | 'rejected') => {
    let result: { ok: boolean; reason?: string } = { ok: false, reason: 'Tidak ditemukan' };
    mutate((prev) => {
      const c = prev.consents.find((x) => x.token === token);
      if (!c) return prev;
      if (c.status !== 'pending') { result = { ok: false, reason: 'Tautan sudah dipakai / kedaluwarsa' }; return prev; }
      if (new Date(c.expires_at).getTime() < Date.now()) {
        result = { ok: false, reason: 'Tautan kedaluwarsa (7 hari)' };
        return {
          ...prev,
          consents: prev.consents.map((x) => (x.id === c.id ? { ...x, status: 'expired' } : x)),
        };
      }
      const status: ConsentStatus = decision;
      result = { ok: true };
      return {
        ...prev,
        consents: prev.consents.map((x) => (x.id === c.id ? { ...x, status, decided_at: nowIso() } : x)),
        notifications: pushNotification(
          prev,
          c.student_user_id,
          `guardian_consent_${status}`,
          status === 'approved' ? 'Izin wali disetujui ✅' : 'Izin wali ditolak',
          status === 'approved'
            ? 'Wali telah menyetujui pemrosesan data. Anda sekarang dapat mengirim pendaftaran internal.'
            : 'Wali menolak izin. Ajukan ulang tautan setelah 1 jam bila diperlukan.',
          '/pendaftaran',
          `consent-${c.id}-${status}`
        ),
        audit_logs: appendAudit(prev, null, 'guardian_consent_decided', 'guardian_consents', c.id, { decision, consent_type: c.consent_type }),
      };
    });
    return result;
  }, [mutate]);

  const markNotificationRead = useCallback((id: string) => {
    if (!sessionId) return;
    mutate((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id && n.user_id === sessionId ? { ...n, read_at: nowIso() } : n)),
    }));
  }, [mutate, sessionId]);

  const addTarget = useCallback((title: string, targetDate: string) => {
    if (!sessionId) return;
    const t: PersonalTarget = { id: uid('t'), user_id: sessionId, title, target_date: targetDate, done: false };
    mutate((prev) => ({ ...prev, targets: [t, ...prev.targets] }));
  }, [mutate, sessionId]);

  const toggleTarget = useCallback((id: string) => {
    if (!sessionId) return;
    mutate((prev) => ({ ...prev, targets: prev.targets.map((t) => (t.id === id && t.user_id === sessionId ? { ...t, done: !t.done } : t)) }));
  }, [mutate, sessionId]);

  const deleteTarget = useCallback((id: string) => {
    if (!sessionId) return;
    mutate((prev) => ({ ...prev, targets: prev.targets.filter((t) => !(t.id === id && t.user_id === sessionId)) }));
  }, [mutate, sessionId]);

  const askChatbot = useCallback((question: string) => {
    const q = question.toLowerCase();
    const programs = db.scholarships.filter((s) => s.status === 'published');
    const matched = programs.filter((s) =>
      q.split(/\s+/).some((word) => word.length > 3 && `${s.title} ${s.summary} ${s.interest_tags.join(' ')} ${s.category}`.toLowerCase().includes(word))
    );
    const targets = matched.length > 0 ? matched.slice(0, 2) : programs.slice(0, 2);
    const citations = targets.map((s) => ({ scholarship_id: s.id, title: s.title, official_url: s.official_url }));
    let answer: string;
    if (q.includes('syarat') || q.includes('dokumen') || q.includes('berkas')) {
      const lines = targets.map((s) => {
        const reqs = db.requirements.filter((r) => r.scholarship_id === s.id && r.is_mandatory);
        return `• **${s.title}**: ${reqs.map((r) => r.title).join('; ') || 'tidak ada syarat dokumen khusus'}.`;
      });
      answer = `Berikut syarat wajib berdasarkan data program resmi di Scholar Bridge:\n${lines.join('\n')}\n\nSelalu cek kembali detail program dan situs resmi penyedia sebelum mengirim.`;
    } else if (q.includes('tenggat') || q.includes('deadline') || q.includes('kapan')) {
      answer = `Berdasarkan data program yang aktif:\n${targets.map((s) => `• **${s.title}**: ditutup ${new Date(s.deadline_at).toLocaleDateString('id-ID', { dateStyle: 'long' })}`).join('\n')}\n\nLihat Timeline untuk pengingat H-7/H-3/H-1.`;
    } else if (q.includes('izin') || q.includes('wali') || q.includes('18')) {
      answer = `Siswa berusia **di bawah 18 tahun** wajib mendapat persetujuan wali (F14) sebelum mengirim pendaftaran internal. Tautan persetujuan tampil di menu **Profil → Izin Wali**. Jika usia sudah ≥ 18 tahun, kewajiban ini dilewati otomatis.`;
    } else if (q.includes('cara') || q.includes('daftar') || q.includes('misi')) {
      answer = `Alur pendaftaran: lengkapi **Profil** → unggah berkas di **Brankas** → lihat kecocokan di **Rekomendasi** → kerjakan **Misi Persyaratan** → kirim di **Pendaftaran**. Untuk jalur eksternal, daftar di situs resmi lalu tandai sudah daftar di Scholar Bridge agar pengingat tetap aktif.`;
    } else if (matched.length === 0) {
      answer = `Pertanyaan ini di luar data program beasiswa yang tersedia di Scholar Bridge. Saya tidak dapat menjanjikan kelulusan atau mengarang syarat. Silakan hubungi penyedia lewat situs resmi program atau buka menu **Katalog** untuk melihat program yang tersedia.`;
    } else {
      answer = `Berdasarkan data program di Scholar Bridge:\n${targets.map((s) => `• **${s.title}** (${s.category}, jenjang ${s.track_target === 'smp' ? 'SMP' : 'SMA/SMK'}): ${s.summary} Minimal nilai ${s.min_avg_score || 'tidak ada'}, kuota ${s.quota_applicants ?? 'terbuka'}.`).join('\n')}\n\nSumber tertaut di bawah ini. Untuk info lebih lanjut, kunjungi situs resmi penyedia.`;
    }
    if (sessionId) {
      mutate((prev) => {
        const today = new Date().toISOString().slice(0, 10);
        const key = `${sessionId}|${today}`;
        return {
          ...prev,
          ai_usage: { ...prev.ai_usage, [key]: (prev.ai_usage[key] ?? 0) + 1 },
          ai_messages: [
            ...prev.ai_messages,
            { id: uid('msg'), user_id: sessionId, role: 'user', content: question, citations: [], created_at: nowIso() },
            { id: uid('msg'), user_id: sessionId, role: 'assistant', content: answer, citations, created_at: nowIso() },
          ],
        };
      });
    }
    return { answer, citations };
  }, [db.requirements, db.scholarships, mutate, sessionId]);

  const createScholarship = useCallback((input: Partial<Scholarship>): Scholarship => {
    if (!sessionId) throw new BizError('Silakan masuk.');
    const prov = db.providers.find((p) => p.owner_user_id === sessionId && p.verification_status === 'verified');
    if (!prov) throw new BizError('Hanya penyedia terverifikasi yang dapat membuat program.');
    const s: Scholarship = {
      id: uid('s'),
      provider_id: prov.id,
      title: input.title ?? 'Program Beasiswa Baru',
      summary: input.summary ?? '',
      description: input.description ?? '',
      track_target: input.track_target ?? 'sma_smk',
      category: input.category ?? 'Prestasi',
      registration_mode: input.registration_mode ?? 'internal',
      official_url: input.official_url ?? 'https://example.org',
      location_scope: input.location_scope ?? ['Jakarta Selatan'],
      interest_tags: input.interest_tags ?? ['akademik'],
      requires_achievement: input.requires_achievement ?? false,
      achievement_categories: input.achievement_categories ?? [],
      min_avg_score: input.min_avg_score ?? 0,
      max_age: input.max_age ?? 19,
      quota_applicants: input.quota_applicants ?? 20,
      deadline_at: input.deadline_at ?? inDays(30),
      announcement_at: input.announcement_at ?? inDays(45),
      benefits: input.benefits ?? [],
      timeline_json: input.timeline_json ?? [],
      status: 'published',
      verified_updated_at: nowIso(),
    };
    mutate((prev) => ({
      ...prev,
      scholarships: [s, ...prev.scholarships],
      audit_logs: appendAudit(prev, sessionId, 'scholarship_created', 'scholarships', s.id),
    }));
    return s;
  }, [db.providers, mutate, sessionId]);

  const updateScholarship = useCallback((id: string, patch: Partial<Scholarship>) => {
    if (!sessionId) return;
    mutate((prev) => ({
      ...prev,
      scholarships: prev.scholarships.map((s) =>
        s.id === id && s.provider_id === prev.providers.find((p) => p.owner_user_id === sessionId)?.id
          ? { ...s, ...patch, verified_updated_at: nowIso() }
          : s
      ),
      audit_logs: appendAudit(prev, sessionId, 'scholarship_updated', 'scholarships', id, { trigger: 'reindex_rag' }),
    }));
  }, [mutate, sessionId]);

  const addRequirement = useCallback((scholarshipId: string, title: string, isMandatory: boolean, docCategory: string | null) => {
    if (!sessionId) return;
    const r: ScholarshipRequirement = {
      id: uid('r'),
      scholarship_id: scholarshipId,
      title,
      req_type: docCategory === 'esai' ? 'essay' : 'document',
      doc_category: docCategory,
      is_mandatory: isMandatory,
      sort_order: db.requirements.filter((x) => x.scholarship_id === scholarshipId).length + 1,
    };
    mutate((prev) => {
      // PRD edge case: syarat baru TIDAK menghapus misi done; tambah misi todo + notif untuk draft
      const draftApps = prev.applications.filter((a) => a.scholarship_id === scholarshipId && a.status === 'draft');
      let missions = prev.missions;
      let notifications = prev.notifications;
      for (const a of draftApps) {
        if (!missions.some((m) => m.student_user_id === a.student_user_id && m.requirement_id === r.id)) {
          missions = [...missions, { id: uid('m'), student_user_id: a.student_user_id, scholarship_id: scholarshipId, requirement_id: r.id, linked_document_id: null, essay_draft_text: '', status: 'todo', reviewer_note: null }];
        }
        notifications = pushNotification(prev, a.student_user_id, 'requirement_added', 'Ada syarat baru', `Penyedia menambahkan syarat baru: ${title}`, '/misi', `req-${r.id}-${a.student_user_id}`);
      }
      return {
        ...prev,
        requirements: [...prev.requirements, r],
        missions,
        notifications,
        audit_logs: appendAudit(prev, sessionId, 'requirement_added', 'scholarship_requirements', r.id),
      };
    });
  }, [db.requirements, mutate, sessionId]);

  const updateApplicationStatus = useCallback((appId: string, status: ApplicationStatus, note?: string) => {
    if (!sessionId) return;
    const allowed: ApplicationStatus[] = ['in_review', 'needs_revision', 'interview', 'accepted', 'rejected'];
    if (!allowed.includes(status)) throw new BizError('Status tidak diizinkan untuk penyedia.');
    if (status === 'needs_revision' && (!note || !note.trim())) throw new BizError('Catatan revisi wajib diisi saat status needs_revision.');
    mutate((prev) => {
      const app = prev.applications.find((a) => a.id === appId);
      if (!app || app.status === 'draft') throw new BizError('Lamaran draft tidak dapat diakses penyedia.');
      const sch = prev.scholarships.find((s) => s.id === app.scholarship_id);
      const prov = prev.providers.find((p) => p.owner_user_id === sessionId);
      if (!prov || sch?.provider_id !== prov.id) throw new BizError('Anda tidak memiliki akses ke lamaran ini.');
      return {
        ...prev,
        applications: prev.applications.map((a) => (a.id === appId ? { ...a, status, reviewer_note: note ?? a.reviewer_note } : a)),
        notifications: pushNotification(
          prev,
          app.student_user_id,
          `application_${status}`,
          `Update status: ${status.replace(/_/g, ' ')}`,
          note ? `Catatan penyedia: ${note}` : `Status lamaran ${sch?.title ?? ''} berubah menjadi ${status.replace(/_/g, ' ')}.`,
          '/pendaftaran',
          `app-status-${appId}-${status}-${Date.now()}`
        ),
        audit_logs: appendAudit(prev, sessionId, 'application_status_changed', 'applications', appId, { status }),
      };
    });
  }, [mutate, sessionId]);

  const reviewApplicationDocument = useCallback((appDocId: string, status: 'valid' | 'needs_revision', comment: string) => {
    if (!sessionId) return;
    mutate((prev) => ({
      ...prev,
      application_documents: prev.application_documents.map((ad) => (ad.id === appDocId ? { ...ad, review_status: status, reviewer_comment: comment } : ad)),
      audit_logs: appendAudit(prev, sessionId, 'document_reviewed', 'application_documents', appDocId, { status }),
    }));
  }, [mutate, sessionId]);

  const verifyProvider = useCallback((providerId: string, decision: 'verified' | 'rejected') => {
    if (!sessionId || db.users.find((u) => u.id === sessionId)?.role !== 'admin') throw new BizError('Hanya admin.');
    mutate((prev) => ({
      ...prev,
      providers: prev.providers.map((p) => (p.id === providerId ? { ...p, verification_status: decision, verified_by: sessionId, verified_at: nowIso() } : p)),
      audit_logs: appendAudit(prev, sessionId, `provider_${decision}`, 'providers', providerId),
    }));
  }, [db.users, mutate, sessionId]);

  const suspendScholarship = useCallback((scholarshipId: string) => {
    if (!sessionId || db.users.find((u) => u.id === sessionId)?.role !== 'admin') throw new BizError('Hanya admin.');
    mutate((prev) => ({
      ...prev,
      scholarships: prev.scholarships.map((s) => (s.id === scholarshipId ? { ...s, status: 'suspended' } : s)),
      audit_logs: appendAudit(prev, sessionId, 'scholarship_suspended', 'scholarships', scholarshipId),
    }));
  }, [db.users, mutate, sessionId]);

  const reportContent = useCallback((targetType: 'program' | 'message', targetId: string, reason: string) => {
    if (!sessionId) return;
    const r: ModerationReport = {
      id: uid('rep'),
      reporter_user_id: sessionId,
      target_type: targetType,
      target_id: targetId,
      reason,
      status: 'open',
      created_at: nowIso(),
    };
    mutate((prev) => ({ ...prev, moderation_reports: [r, ...prev.moderation_reports] }));
  }, [mutate, sessionId]);

  const resolveReport = useCallback((reportId: string, status: 'resolved' | 'dismissed') => {
    mutate((prev) => ({
      ...prev,
      moderation_reports: prev.moderation_reports.map((r) => (r.id === reportId ? { ...r, status } : r)),
      audit_logs: appendAudit(prev, sessionId, 'moderation_report_resolved', 'moderation_reports', reportId, { status }),
    }));
  }, [mutate, sessionId]);

  const resetDemo = useCallback(() => {
    const fresh = createSeedState();
    setDb(fresh);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    setSessionId(null);
  }, []);

  const value: StoreCtx = {
    db, currentUser, login, register, logout, updateProfile, updateAvatar,
    uploadDocument, confirmOcr, deleteDocument, startMissions, updateMission,
    submitApplication, requestGuardianConsent, resendGuardianConsent, decideGuardianConsent,
    markNotificationRead, addTarget, toggleTarget, deleteTarget, ensureReminders, askChatbot,
    createScholarship, updateScholarship, addRequirement, updateApplicationStatus,
    reviewApplicationDocument, verifyProvider, suspendScholarship, reportContent, resolveReport, resetDemo,
  };

  if (!hydrated) return null;

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore harus dipakai di dalam StoreProvider');
  return ctx;
}

export function roleLabel(role: Role): string {
  return role === 'student' ? 'Siswa' : role === 'provider' ? 'Penyedia' : 'Admin';
}

export function statusLabel(status: ApplicationStatus | MissionStatus | string): string {
  const map: Record<string, string> = {
    draft: 'Draf', submitted: 'Terkirim', in_review: 'Sedang Ditinjau', needs_revision: 'Perlu Revisi',
    interview: 'Wawancara', accepted: 'Diterima', rejected: 'Tidak Diterima', withdrawn: 'Ditarik',
    expired: 'Kedaluwarsa', external_marked_submitted: 'Daftar Eksternal Ditandai',
    todo: 'Belum Dikerjakan', done: 'Selesai', pending: 'Menunggu', approved: 'Disetujui',
    verified: 'Terverifikasi', suspended: 'Ditangguhkan', clean: 'Aman',
  };
  return map[status] ?? status.replace(/_/g, ' ');
}
