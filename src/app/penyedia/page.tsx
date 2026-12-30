'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardCheck, FileText, Plus, ShieldCheck } from 'lucide-react';
import { Badge, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { BizError, useStore } from '@/lib/store';
import type { ApplicationStatus } from '@/lib/types';

export default function ProviderPage() {
  const { currentUser, db, createScholarship, updateScholarship, addRequirement, updateApplicationStatus, reviewApplicationDocument } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState<'applicants' | 'programs'>('applicants');
  const [error, setError] = useState('');
  const [note, setNote] = useState<Record<string, string>>({});
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newReq, setNewReq] = useState<Record<string, string>>({});

  useEffect(() => { if (!currentUser || currentUser.role !== 'provider') router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser || currentUser.role !== 'provider') return null;

  const provider = db.providers.find((p) => p.owner_user_id === currentUser.id);
  const myPrograms = db.scholarships.filter((s) => s.provider_id === provider?.id);
  // KRITIS: penyedia HANYA melihat lamaran non-draft milik program sendiri
  const applicants = db.applications.filter(
    (a) => a.status !== 'draft' && myPrograms.some((s) => s.id === a.scholarship_id)
  );

  const changeStatus = (appId: string, status: ApplicationStatus) => {
    setError('');
    try { updateApplicationStatus(appId, status, note[appId] ?? ''); } catch (e) { setError(e instanceof BizError ? e.message : 'Gagal.'); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Dasbor Penyedia (F08)" subtitle={provider ? `${provider.org_name} · ${provider.verification_status}` : 'Akun belum terhubung ke penyedia'} />
      {provider?.verification_status !== 'verified' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-900">
          Status verifikasi: {provider?.verification_status ?? 'belum ada'}. Publikasi program hanya untuk penyedia terverifikasi.
        </div>
      )}
      {error && <div className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700"><AlertTriangle size={16} /> {error}</div>}

      <div className="grid grid-cols-3 gap-3">
        {[
          ['Program Saya', myPrograms.length],
          ['Pendaftar Masuk', applicants.length],
          ['Perlu Revisi', applicants.filter((a) => a.status === 'needs_revision').length],
        ].map(([label, val]) => <div key={label as string} className="card !p-4"><p className="text-2xl font-extrabold text-blue-700">{val}</p><p className="text-xs font-semibold text-slate-500">{label}</p></div>)}
      </div>

      <div className="flex gap-2">
        <button onClick={() => setTab('applicants')} className={`btn !py-2 text-xs ${tab === 'applicants' ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}><ClipboardCheck size={15} /> Pendaftar</button>
        <button onClick={() => setTab('programs')} className={`btn !py-2 text-xs ${tab === 'programs' ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}><ShieldCheck size={15} /> Program & Syarat</button>
      </div>

      {tab === 'applicants' && (
        <div className="space-y-3">
          {applicants.length === 0 && <EmptyState title="Belum ada pendaftar non-draf" desc="Draf siswa sengaja disembunyikan dari penyedia sesuai RBAC PRD." />}
          {applicants.map((a) => {
            const student = db.users.find((u) => u.id === a.student_user_id);
            const prof = db.profiles.find((p) => p.user_id === a.student_user_id);
            const sch = db.scholarships.find((s) => s.id === a.scholarship_id);
            const appDocs = db.application_documents.filter((ad) => ad.application_id === a.id);
            return (
              <div key={a.id} className="card !p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-slate-900">{student?.full_name ?? 'Siswa'}</p>
                    <p className="text-xs text-slate-500">{prof?.school_name ?? '-'} · Nilai {prof?.avg_score ?? '-'} · {sch?.title}</p>
                    <p className="mt-1 text-[11px] text-slate-400">Dikirim {a.submitted_at ? new Date(a.submitted_at).toLocaleString('id-ID') : '-'}</p>
                  </div>
                  <StatusBadge status={a.status} />
                </div>

                <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700"><FileText size={14} /> Berkas Snapshot (immutable, akses via salinan terkirim)</p>
                  {appDocs.length === 0 && <p className="text-xs text-slate-500">Tidak ada berkas terlampir (jalur eksternal / esai saja).</p>}
                  {appDocs.map((ad) => {
                    const snap = db.snapshots.find((sn) => sn.id === ad.snapshot_id);
                    return (
                      <div key={ad.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 text-xs">
                        <div><p className="font-bold text-slate-800">{snap?.file_name ?? 'Snapshot'}</p><p className="text-[10px] text-slate-400">SHA256 {snap?.sha256_checksum.slice(0, 16)}… · {snap?.mime_type}</p></div>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge status={ad.review_status} />
                          <button onClick={() => reviewApplicationDocument(ad.id, 'valid', 'Berkas sesuai')} className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">Valid</button>
                          <button onClick={() => reviewApplicationDocument(ad.id, 'needs_revision', 'Berkas perlu diperbaiki')} className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-bold text-rose-700">Revisi</button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 border-t border-slate-100 pt-3">
                  <label className="label">Catatan Penyedia (wajib untuk status Perlu Revisi)</label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input className="input flex-1" placeholder="Contoh: ungkap rapor semester 5 yang lebih baru" value={note[a.id] ?? ''} onChange={(e) => setNote({ ...note, [a.id]: e.target.value })} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(['in_review', 'needs_revision', 'interview', 'accepted', 'rejected'] as ApplicationStatus[]).map((st) => (
                      <button key={st} onClick={() => changeStatus(a.id, st)} className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${['accepted'].includes(st) ? 'bg-emerald-600 text-white' : ['rejected', 'needs_revision'].includes(st) ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-blue-50 text-blue-700 border border-blue-200'}`}>
                        {st.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'programs' && (
        <div className="space-y-4">
          <div className="card !p-5">
            <h2 className="section-title">Buat Program Baru</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div><label className="label">Judul Program</label><input className="input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Beasiswa ..." /></div>
              <div><label className="label">Ringkasan</label><input className="input" value={newSummary} onChange={(e) => setNewSummary(e.target.value)} placeholder="Deskripsi singkat" /></div>
            </div>
            <button className="btn-primary mt-3 !py-2 text-xs" onClick={() => {
              setError('');
              try { createScholarship({ title: newTitle || 'Beasiswa Baru Cakrawala', summary: newSummary }); setNewTitle(''); setNewSummary(''); }
              catch (e) { setError(e instanceof BizError ? e.message : 'Gagal.'); }
            }}><Plus size={14} /> Terbitkan Program (published)</button>
          </div>

          {myPrograms.map((s) => {
            const reqs = db.requirements.filter((r) => r.scholarship_id === s.id);
            return (
              <div key={s.id} className="card !p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><Link href={`/katalog/${s.id}`} className="font-extrabold text-slate-900 hover:text-blue-700">{s.title}</Link><p className="muted mt-0.5">{s.summary}</p></div>
                  <Badge tone={s.status === 'published' ? 'green' : 'amber'}>{s.status}</Badge>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <button onClick={() => updateScholarship(s.id, { deadline_at: new Date(Date.now() + 14 * 86400000).toISOString() })} className="btn-ghost !py-1.5 !text-xs">Ubah tenggat → 14 hari (uji re-index RAG)</button>
                </div>
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="text-xs font-bold text-slate-700">Syarat Program ({reqs.length})</p>
                  <ul className="mt-2 space-y-1 text-xs text-slate-600">
                    {reqs.map((r) => <li key={r.id}>• {r.title} {r.is_mandatory && <Badge>Wajib</Badge>}</li>)}
                  </ul>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input className="input flex-1" placeholder="Tambah syarat baru (misi done siswa tidak dihapus)" value={newReq[s.id] ?? ''} onChange={(e) => setNewReq({ ...newReq, [s.id]: e.target.value })} />
                    <button className="btn-primary !py-2 text-xs" onClick={() => { if (newReq[s.id]?.trim()) { addRequirement(s.id, newReq[s.id].trim(), true, 'lainnya'); setNewReq({ ...newReq, [s.id]: '' }); } }}><CheckCircle2 size={14} /> Tambah Syarat</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
