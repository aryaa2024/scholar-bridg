'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, ClipboardCheck, ExternalLink, LockKeyhole, Send, ShieldCheck } from 'lucide-react';
import { Badge, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { ageFromBirthDate, mandatoryStats } from '@/lib/matching';
import { BizError, statusLabel, useStore } from '@/lib/store';

export default function ApplicationsPage() {
  const { currentUser, db, submitApplication } = useStore();
  const router = useRouter();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState('');

  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser) return null;

  const profile = db.profiles.find((p) => p.user_id === currentUser.id);
  const age = ageFromBirthDate(profile?.birth_date ?? null);
  const consent = db.consents.find((c) => c.student_user_id === currentUser.id && c.status === 'approved' && new Date(c.expires_at) > new Date());
  const myApps = db.applications.filter((a) => a.student_user_id === currentUser.id);
  const docs = db.documents.filter((d) => d.owner_user_id === currentUser.id && !d.deleted_at);
  const snapshots = db.snapshots;

  const onSend = (scholarshipId: string, mode: 'internal' | 'external') => {
    setError(''); setSuccess(''); setBusyId(scholarshipId + mode);
    try {
      const app = submitApplication(scholarshipId, mode);
      setSuccess(
        mode === 'internal'
          ? `Lamaran internal berhasil dikirim! ${snapshots.length} salinan berkas (snapshot) dibuat agar penilaian penyedia tidak berubah bila brankas diubah.`
          : 'Status daftar eksternal ditandai. Pengingat tenggat tetap aktif.'
      );
      void app;
    } catch (e) {
      setError(e instanceof BizError ? e.message : 'Gagal mengirim lamaran.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Pendaftaran & Status (F07)" subtitle="Kirim lamaran internal (dengan snapshot berkas) atau catat jalur eksternal" />

      {age !== null && age < 18 && (
        <div className={`rounded-2xl border p-4 ${consent ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
          <div className="flex items-start gap-3">
            {consent ? <ShieldCheck size={20} className="text-emerald-700" /> : <LockKeyhole size={20} className="text-amber-700" />}
            <div>
              <p className={`text-sm font-bold ${consent ? 'text-emerald-900' : 'text-amber-900'}`}>
                {consent ? 'Izin wali sudah disetujui ✓' : 'Izin wali wajib (F14)'}
              </p>
              <p className={`mt-0.5 text-xs ${consent ? 'text-emerald-800' : 'text-amber-800'}`}>
                {consent
                  ? `Usia ${age} tahun · Persetujuan dari ${consent.guardian_name} (${consent.guardian_email}) aktif.`
                  : `Usia ${age} tahun · Siswa < 18 tahun tidak dapat mengirim pendaftaran internal sebelum wali menyetujui.`}
              </p>
              {!consent && <Link href="/profil" className="mt-2 inline-block text-xs font-bold text-amber-900 underline">Buka Izin Wali →</Link>}
            </div>
          </div>
        </div>
      )}

      {error && <div className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700"><AlertTriangle size={16} className="shrink-0" /> {error}</div>}
      {success && <div className="flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800"><CheckCircle2 size={16} className="shrink-0" /> {success}</div>}

      <div className="space-y-3">
        {myApps.length === 0 && <EmptyState icon={<ClipboardCheck size={22} />} title="Belum ada pendaftaran" desc="Mulai misi dari detail beasiswa untuk membuat draf pendaftaran." action={<Link href="/katalog" className="btn-primary">Lihat Katalog</Link>} />}
        {myApps.map((app) => {
          const s = db.scholarships.find((x) => x.id === app.scholarship_id);
          if (!s) return null;
          const reqs = db.requirements.filter((r) => r.scholarship_id === s.id);
          const missions = db.missions.filter((m) => m.student_user_id === currentUser.id && m.scholarship_id === s.id);
          const stats = mandatoryStats(reqs, missions);
          const appSnaps = db.application_documents.filter((ad) => ad.application_id === app.id).map((ad) => snapshots.find((sn) => sn.id === ad.snapshot_id)).filter(Boolean);
          const isDraft = app.status === 'draft';
          return (
            <div key={app.id} className="card !p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link href={`/katalog/${s.id}`} className="font-extrabold text-slate-900 hover:text-blue-700">{s.title}</Link>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <Badge tone={s.registration_mode === 'internal' ? 'green' : 'amber'}>{s.registration_mode === 'internal' ? 'Internal' : 'Eksternal'}</Badge>
                    <Badge>Misi {stats.done}/{stats.total}</Badge>
                    <span className="text-[11px] font-semibold text-slate-500">Tenggat {new Date(s.deadline_at).toLocaleDateString('id-ID')}</span>
                  </div>
                </div>
                <StatusBadge status={app.status} />
              </div>

              {app.reviewer_note && (
                <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><strong>Catatan Penyedia:</strong> {app.reviewer_note}</div>
              )}

              {appSnaps.length > 0 && (
                <div className="mt-3 rounded-xl bg-slate-50 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700"><LockKeyhole size={13} /> Salinan berkas terkirim (snapshot immutable · {appSnaps.length})</p>
                  <ul className="mt-1.5 space-y-1 text-[11px] text-slate-500">
                    {appSnaps.map((sn) => <li key={sn!.id}>• {sn!.file_name} <span className="text-slate-400">· SHA256 {sn!.sha256_checksum.slice(0, 12)}…</span></li>)}
                  </ul>
                  <p className="mt-1.5 text-[10px] text-slate-400">Mengubah atau menghapus berkas di Brankas tidak mengubah salinan yang sedang dinilai penyedia.</p>
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <Link href="/misi" className="btn-ghost !py-2 text-xs">Kelola Misi ({stats.done}/{stats.total})</Link>
                {isDraft && s.registration_mode === 'internal' && (
                  <button disabled={busyId !== ''} onClick={() => onSend(s.id, 'internal')} className="btn-primary !py-2 text-xs">
                    <Send size={14} /> Kirim Lamaran Internal
                  </button>
                )}
                {isDraft && s.registration_mode === 'external' && (
                  <>
                    <a href={s.official_url} target="_blank" rel="noreferrer" className="btn-ghost !py-2 text-xs"><ExternalLink size={14} /> Daftar di Situs Resmi <ArrowUpRight size={12} /></a>
                    <button disabled={busyId !== ''} onClick={() => onSend(s.id, 'external')} className="btn-primary !py-2 text-xs"><CheckCircle2 size={14} /> Sudah Daftar (Tandai)</button>
                  </>
                )}
                {!isDraft && <span className="self-center text-xs font-semibold text-slate-500">Dikirim {app.submitted_at ? new Date(app.submitted_at).toLocaleString('id-ID') : '-'} · Status: {statusLabel(app.status)}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-center text-[11px] text-slate-500">Berkas aktif di brankas: {docs.length}/20 · Penyedia tidak dapat melihat draf maupun brankas mentah siswa.</p>
    </div>
  );
}
