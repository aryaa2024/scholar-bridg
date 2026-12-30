'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowUpRight, CalendarDays, CheckCircle2, ClipboardList, ExternalLink, Gift, MapPin, ShieldCheck, Sparkles, Target } from 'lucide-react';
import { Badge, EligibilityBadge, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { calculateMatch, mandatoryStats } from '@/lib/matching';
import { useStore } from '@/lib/store';

export default function ScholarshipDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { db, currentUser, startMissions } = useStore();
  const s = db.scholarships.find((x) => x.id === params.id);
  if (!s) return <EmptyState title="Program tidak ditemukan" action={<Link href="/katalog" className="btn-primary">Kembali ke Katalog</Link>} />;

  const provider = db.providers.find((p) => p.id === s.provider_id);
  const reqs = db.requirements.filter((r) => r.scholarship_id === s.id).sort((a, b) => a.sort_order - b.sort_order);
  const profile = currentUser ? db.profiles.find((p) => p.user_id === currentUser.id) : undefined;
  const missions = db.missions.filter((m) => m.student_user_id === currentUser?.id && m.scholarship_id === s.id);
  const stats = mandatoryStats(reqs, missions);
  const match = profile
    ? calculateMatch({ profile, scholarship: s, mandatoryTotal: stats.total, mandatoryDone: stats.done })
    : null;
  const app = currentUser ? db.applications.find((a) => a.student_user_id === currentUser.id && a.scholarship_id === s.id) : null;

  const onStart = () => {
    if (!currentUser) return router.push('/masuk');
    startMissions(s.id);
    router.push('/misi');
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Detail Beasiswa" back="/katalog" />

      <div className="card !p-5">
        <div className="flex flex-wrap gap-2">
          <Badge tone={s.track_target === 'smp' ? 'sky' : 'blue'}>{s.track_target === 'smp' ? 'SMP' : 'SMA/SMK'}</Badge>
          <Badge>{s.category}</Badge>
          <Badge tone={s.registration_mode === 'internal' ? 'green' : 'amber'}>{s.registration_mode === 'internal' ? 'Daftar Internal' : 'Jalur Eksternal'}</Badge>
          {provider?.verification_status === 'verified' && <Badge tone="green"><ShieldCheck size={11} className="mr-1" /> Penyedia Terverifikasi</Badge>}
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">{s.title}</h1>
        <p className="muted mt-2">{s.summary}</p>
        <p className="mt-3 text-sm leading-relaxed text-slate-700">{s.description}</p>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3 text-xs sm:grid-cols-4">
          <div><p className="font-bold text-slate-400">Penyedia</p><p className="mt-0.5 font-bold text-slate-800">{provider?.org_name ?? '-'}</p></div>
          <div><p className="font-bold text-slate-400">Tenggat</p><p className="mt-0.5 font-bold text-slate-800">{new Date(s.deadline_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })}</p></div>
          <div><p className="font-bold text-slate-400">Min. Nilai</p><p className="mt-0.5 font-bold text-slate-800">{s.min_avg_score > 0 ? s.min_avg_score : 'Tidak ada'}</p></div>
          <div><p className="font-bold text-slate-400">Batas Usia</p><p className="mt-0.5 font-bold text-slate-800">{s.max_age ? `≤ ${s.max_age} thn` : 'Tidak ada'}</p></div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <a href={s.official_url} target="_blank" rel="noreferrer" className="btn-ghost !py-2 text-xs">
            <ExternalLink size={14} /> Situs Resmi Penyedia <ArrowUpRight size={13} />
          </a>
          <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600">
            Pembaruan data: {new Date(s.verified_updated_at).toLocaleDateString('id-ID')}
          </span>
        </div>
      </div>

      {match && (
        <div className="card !p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2"><Sparkles size={18} className="text-blue-700" /><h2 className="section-title">Kecocokan Profilmu (F04)</h2></div>
            <span className="rounded-2xl bg-[#1D4ED8] px-4 py-1.5 text-xl font-extrabold text-white">{match.match_score}%</span>
          </div>
          <div className="mt-3"><EligibilityBadge status={match.eligibility_status} /></div>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-600">
            {match.reasons.map((r) => <li key={r} className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0 text-blue-600" /> {r}</li>)}
          </ul>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
            {[
              ['Akademik', match.breakdown.academic, 35],
              ['Jenjang+Lokasi', match.breakdown.track_location, 20],
              ['Syarat Wajib', match.breakdown.mandatory, 25],
              ['Minat', match.breakdown.interest, 10],
              ['Prestasi', match.breakdown.achievement, 10],
            ].map(([label, val, max]) => (
              <div key={label as string} className="rounded-xl bg-slate-50 p-2.5">
                <p className="font-semibold text-slate-500">{label}</p>
                <p className="mt-0.5 font-extrabold text-slate-900">{Number(val).toFixed(val === 12.5 || Number(val) % 1 !== 0 ? 1 : 0)} / {max}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card">
          <h2 className="flex items-center gap-2 section-title"><ClipboardList size={18} className="text-blue-700" /> Syarat Program ({reqs.length})</h2>
          <ul className="mt-3 space-y-2.5">
            {reqs.map((r) => {
              const m = missions.find((x) => x.requirement_id === r.id);
              return (
                <li key={r.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 p-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{r.title}</p>
                    <p className="text-[11px] text-slate-500">{r.is_mandatory ? 'Wajib' : 'Opsional'} · {r.req_type === 'essay' ? 'Esai' : 'Dokumen'}</p>
                  </div>
                  {m && <StatusBadge status={m.status} />}
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-4">
          <div className="card">
            <h2 className="flex items-center gap-2 section-title"><Gift size={18} className="text-emerald-700" /> Fasilitas</h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-700">
              {(s.benefits.length ? s.benefits : ['Lihat detail di situs resmi']).map((b) => <li key={b} className="flex gap-2"><CheckCircle2 size={15} className="mt-0.5 text-emerald-600" /> {b}</li>)}
            </ul>
          </div>
          <div className="card">
            <h2 className="flex items-center gap-2 section-title"><MapPin size={18} className="text-sky-600" /> Cakupan Lokasi & Minat</h2>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {s.location_scope.map((l) => <Badge key={l} tone="sky">{l}</Badge>)}
              {s.interest_tags.map((t) => <Badge key={t}>{t}</Badge>)}
            </div>
          </div>
          {s.timeline_json.length > 0 && (
            <div className="card">
              <h2 className="flex items-center gap-2 section-title"><CalendarDays size={18} className="text-amber-600" /> Timeline</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {s.timeline_json.map((t) => <li key={t.label} className="flex justify-between border-b border-slate-100 pb-1.5 last:border-0"><span>{t.label}</span><span className="font-bold text-slate-700">{t.date}</span></li>)}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Target size={18} className="text-blue-700" />
          {app ? <>Status lamaranmu: <StatusBadge status={app.status} /></> : 'Mulai misi persyaratan untuk memantau progres dan mengirim lamaran.'}
        </div>
        <div className="flex gap-2">
          <Link href="/misi" className="btn-ghost !py-2 text-xs">Lihat Misi</Link>
          <button onClick={onStart} className="btn-primary !py-2 text-xs">{app ? 'Buka Misi' : 'Mulai Misi Persyaratan'}</button>
        </div>
      </div>
    </div>
  );
}
