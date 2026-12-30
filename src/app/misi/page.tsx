'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, FileText, PenLine, Target } from 'lucide-react';
import { Badge, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { useStore } from '@/lib/store';
import type { MissionStatus } from '@/lib/types';

export default function MissionsPage() {
  const { currentUser, db, updateMission, startMissions } = useStore();
  const router = useRouter();
  const [selectedScholarship, setSelectedScholarship] = useState<string>('all');
  const [editingEssay, setEditingEssay] = useState<string | null>(null);
  const [essayText, setEssayText] = useState('');

  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser) return null;

  const missions = db.missions.filter(
    (m) => m.student_user_id === currentUser.id && (selectedScholarship === 'all' || m.scholarship_id === selectedScholarship)
  );
  const docs = db.documents.filter((d) => d.owner_user_id === currentUser.id && !d.deleted_at);
  const startedIds = Array.from(new Set(db.missions.filter((m) => m.student_user_id === currentUser.id).map((m) => m.scholarship_id)));
  const available = db.scholarships.filter((s) => s.status === 'published' && !startedIds.includes(s.id));
  const myApps = db.applications.filter((a) => a.student_user_id === currentUser.id);

  const setStatus = (id: string, status: MissionStatus) => updateMission(id, { status });

  return (
    <div className="space-y-5">
      <PageHeader title="Misi Persyaratan (F05)" subtitle="Setiap syarat program menjadi misi yang bisa dipantau" />

      <div className="card flex flex-wrap items-center justify-between gap-3 !p-4">
        <div className="flex items-center gap-2">
          <select className="input !w-auto" value={selectedScholarship} onChange={(e) => setSelectedScholarship(e.target.value)}>
            <option value="all">Semua Program</option>
            {startedIds.map((id) => <option key={id} value={id}>{db.scholarships.find((s) => s.id === id)?.title ?? id}</option>)}
          </select>
        </div>
        <Link href="/pendaftaran" className="btn-primary !py-2 text-xs">Ke Pendaftaran <ArrowRight size={14} /></Link>
      </div>

      {available.length > 0 && (
        <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <p className="text-xs font-bold text-blue-900">Mulai misi untuk program lain:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {available.map((s) => <button key={s.id} onClick={() => { startMissions(s.id); setSelectedScholarship(s.id); }} className="btn-ghost !py-1.5 text-xs">+ {s.title}</button>)}
          </div>
        </div>
      )}

      {missions.length === 0 ? (
        <EmptyState icon={<Target size={22} />} title="Belum ada misi" desc="Buka detail beasiswa dan klik 'Mulai Misi Persyaratan'." action={<Link href="/katalog" className="btn-primary">Jelajahi Katalog</Link>} />
      ) : (
        <div className="space-y-3">
          {missions.map((m) => {
            const req = db.requirements.find((r) => r.id === m.requirement_id);
            const sch = db.scholarships.find((s) => s.id === m.scholarship_id);
            const linked = docs.find((d) => d.id === m.linked_document_id);
            const app = myApps.find((a) => a.scholarship_id === m.scholarship_id);
            return (
              <div key={m.id} className="card !p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-blue-700">{sch?.title}</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">{req?.title ?? 'Syarat'}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge>{req?.is_mandatory ? 'Wajib' : 'Opsional'}</Badge>
                      <Badge tone="sky">{req?.req_type === 'essay' ? 'Esai' : 'Dokumen'}</Badge>
                      {m.reviewer_note && <Badge tone="amber">Catatan: {m.reviewer_note}</Badge>}
                    </div>
                  </div>
                  <StatusBadge status={m.status} />
                </div>

                {app?.status === 'needs_revision' && app.reviewer_note && (
                  <div className="mt-3 rounded-xl bg-rose-50 p-2.5 text-xs text-rose-800"><strong>Catatan penyedia:</strong> {app.reviewer_note}</div>
                )}

                {req?.req_type === 'document' && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <FileText size={15} className="text-slate-400" />
                    <select className="input !w-auto !py-1.5 text-xs" value={m.linked_document_id ?? ''}
                      onChange={(e) => updateMission(m.id, { linked_document_id: e.target.value || null, status: e.target.value ? 'in_review' : 'todo' })}>
                      <option value="">-- Tautkan berkas dari Brankas --</option>
                      {docs.map((d) => <option key={d.id} value={d.id}>{d.file_name} ({d.doc_category})</option>)}
                    </select>
                    {linked && <Badge tone="green">Tertaut: {linked.file_name}</Badge>}
                    <Link href="/brankas" className="text-xs font-bold text-blue-700 underline">Kelola Brankas</Link>
                  </div>
                )}

                {req?.req_type === 'essay' && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    {editingEssay === m.id ? (
                      <div className="space-y-2">
                        <textarea rows={4} className="input" placeholder="Tulis draf esai motivasi (maks. 500 kata)..." value={essayText} onChange={(e) => setEssayText(e.target.value)} />
                        <div className="flex gap-2">
                          <button className="btn-primary !py-1.5 text-xs" onClick={() => { updateMission(m.id, { essay_draft_text: essayText, status: essayText.trim() ? 'in_review' : 'todo' }); setEditingEssay(null); }}>Simpan Draf</button>
                          <button className="btn-ghost !py-1.5 text-xs" onClick={() => setEditingEssay(null)}>Batal</button>
                        </div>
                      </div>
                    ) : (
                      <button className="btn-ghost !py-1.5 text-xs" onClick={() => { setEditingEssay(m.id); setEssayText(m.essay_draft_text); }}>
                        <PenLine size={14} /> {m.essay_draft_text ? 'Edit draf esai' : 'Tulis draf esai'}
                      </button>
                    )}
                    {m.essay_draft_text && <p className="muted mt-2 line-clamp-2">{m.essay_draft_text}</p>}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <span className="text-xs font-bold text-slate-500">Ubah status:</span>
                  {(['todo', 'in_review', 'needs_revision', 'done'] as MissionStatus[]).map((st) => (
                    <button key={st} onClick={() => setStatus(m.id, st)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${m.status === st ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                      {st === 'done' && <CheckCircle2 size={11} className="mr-1 inline" />}
                      {st === 'todo' ? 'Belum' : st === 'in_review' ? 'Ditinjau' : st === 'needs_revision' ? 'Perlu Revisi' : 'Selesai'}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
