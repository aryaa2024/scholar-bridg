'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Flag, ShieldCheck, XCircle } from 'lucide-react';
import { Badge, PageHeader, StatusBadge } from '@/components/ui';
import { BizError, useStore } from '@/lib/store';

export default function AdminPage() {
  const { currentUser, db, verifyProvider, suspendScholarship, resolveReport } = useStore();
  const router = useRouter();
  const [tab, setTab] = useState<'verify' | 'moderation' | 'audit'>('verify');
  const [error, setError] = useState('');

  useEffect(() => { if (!currentUser || currentUser.role !== 'admin') router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser || currentUser.role !== 'admin') return null;

  const action = (fn: () => void) => { setError(''); try { fn(); } catch (e) { setError(e instanceof BizError ? e.message : 'Gagal.'); } };

  return (
    <div className="space-y-5">
      <PageHeader title="Panel Admin (F15)" subtitle="Verifikasi penyedia, moderasi program, dan jejak audit append-only" />
      {error && <div className="flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700"><AlertTriangle size={16} /> {error}</div>}

      <div className="flex flex-wrap gap-2">
        {[
          ['verify', 'Verifikasi Penyedia'],
          ['moderation', 'Moderasi & Laporan'],
          ['audit', 'Audit Log'],
        ].map(([k, label]) => (
          <button key={k} onClick={() => setTab(k as typeof tab)} className={`btn !py-2 text-xs ${tab === k ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}>{label}</button>
        ))}
      </div>

      {tab === 'verify' && (
        <div className="space-y-3">
          <p className="muted">Hanya program dari penyedia berstatus <strong>verified</strong> yang tampil di katalog publik dan indeks chatbot.</p>
          {db.providers.map((p) => (
            <div key={p.id} className="card !p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div><p className="font-extrabold text-slate-900">{p.org_name}</p><p className="muted">{p.org_type.replace('_', ' ')} · Owner: {db.users.find((u) => u.id === p.owner_user_id)?.email}</p></div>
                <StatusBadge status={p.verification_status} />
              </div>
              <div className="mt-3 flex gap-2">
                <button onClick={() => action(() => verifyProvider(p.id, 'verified'))} className="btn !bg-emerald-600 !py-2 text-xs text-white"><CheckCircle2 size={14} /> Verifikasi</button>
                <button onClick={() => action(() => verifyProvider(p.id, 'rejected'))} className="btn-ghost !py-2 text-xs text-rose-600"><XCircle size={14} /> Tolak</button>
              </div>
            </div>
          ))}
          <div className="card !p-5">
            <h2 className="section-title">Moderasi Program</h2>
            <div className="mt-3 space-y-2">
              {db.scholarships.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-sm">
                  <div><Link href={`/katalog/${s.id}`} className="font-bold text-slate-800">{s.title}</Link><p className="text-xs text-slate-500">Tenggat {new Date(s.deadline_at).toLocaleDateString('id-ID')}</p></div>
                  <div className="flex items-center gap-2">
                    <Badge tone={s.status === 'published' ? 'green' : 'red'}>{s.status}</Badge>
                    {s.status !== 'suspended' && <button onClick={() => action(() => suspendScholarship(s.id))} className="btn-ghost !py-1.5 text-xs text-rose-600">Tangguhkan</button>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'moderation' && (
        <div className="card !p-5">
          <h2 className="section-title flex items-center gap-2"><Flag size={18} className="text-amber-600" /> Laporan Moderasi ({db.moderation_reports.length})</h2>
          {db.moderation_reports.length === 0 ? <p className="muted mt-3">Belum ada laporan masuk.</p> : (
            <div className="mt-3 space-y-2">
              {db.moderation_reports.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                  <div><p className="text-sm font-bold">{r.target_type} · {r.target_id}</p><p className="text-xs text-slate-600">{r.reason}</p><p className="text-[11px] text-slate-400">Pelapor: {db.users.find((u) => u.id === r.reporter_user_id)?.full_name} · {new Date(r.created_at).toLocaleString('id-ID')}</p></div>
                  <div className="flex items-center gap-2"><StatusBadge status={r.status} />
                    <button onClick={() => action(() => resolveReport(r.id, 'resolved'))} className="btn-ghost !py-1 text-xs">Selesaikan</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="card !p-5">
          <h2 className="section-title flex items-center gap-2"><ShieldCheck size={18} className="text-emerald-700" /> Audit Log (append-only)</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500"><tr><th className="py-2">#</th><th>Waktu</th><th>Aktor</th><th>Aksi</th><th>Target</th><th>Meta</th></tr></thead>
              <tbody>
                {[...db.audit_logs].reverse().map((l) => (
                  <tr key={l.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 text-slate-400">{l.id}</td>
                    <td className="py-2 whitespace-nowrap text-slate-500">{new Date(l.created_at).toLocaleString('id-ID')}</td>
                    <td className="py-2">{l.actor_user_id ? db.users.find((u) => u.id === l.actor_user_id)?.email ?? l.actor_user_id : 'Wali/Publik'}</td>
                    <td className="py-2 font-bold text-slate-800">{l.action}</td>
                    <td className="py-2 text-slate-500">{l.target_table}:{l.target_id.slice(0, 12)}</td>
                    <td className="py-2 text-slate-400">{JSON.stringify(l.metadata_json)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
