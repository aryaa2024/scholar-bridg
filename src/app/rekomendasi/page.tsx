'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ArrowRight, Info, Sparkles } from 'lucide-react';
import { EligibilityBadge, PageHeader } from '@/components/ui';
import { calculateMatch, compareRecommendations, mandatoryStats } from '@/lib/matching';
import { useStore } from '@/lib/store';

export default function RecommendationsPage() {
  const { currentUser, db } = useStore();
  const router = useRouter();
  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser) return null;

  const profile = db.profiles.find((p) => p.user_id === currentUser.id);
  const missions = db.missions.filter((m) => m.student_user_id === currentUser.id);

  const items = db.scholarships
    .filter((s) => s.status === 'published')
    .map((s) => {
      const stats = mandatoryStats(db.requirements.filter((r) => r.scholarship_id === s.id), missions);
      return {
        scholarship: s,
        match: calculateMatch({
          profile: profile ?? { track: 'sma_smk', city: '', avg_score: null, birth_date: null, interests: [], achievements_json: [] },
          scholarship: s,
          mandatoryTotal: stats.total,
          mandatoryDone: stats.done,
        }),
      };
    })
    .sort(compareRecommendations);

  return (
    <div className="space-y-5">
      <PageHeader title="Rekomendasi Skor (F04)" subtitle="Deterministik, transparan, tidak dipengaruhi paket berbayar" />
      <div className="flex items-start gap-2.5 rounded-2xl border border-blue-100 bg-blue-50 p-3.5 text-xs text-blue-900">
        <Info size={16} className="mt-0.5 shrink-0" />
        <p><strong>Rumus:</strong> Nilai Akademik (35) + Jenjang & Lokasi (20) + Syarat Wajib (25) + Minat & Prestasi (20). Urutan: status kelayakan → skor tertinggi → tenggat terdekat → pembaruan terbaru. Program yang belum memenuhi tetap tampil di bawah beserta alasannya.</p>
      </div>

      <div className="space-y-3">
        {items.map(({ scholarship: s, match }, i) => (
          <Link key={s.id} href={`/katalog/${s.id}`} className="card block hover:border-blue-300">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sm font-extrabold text-slate-600">{i + 1}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-extrabold text-slate-900">{s.title}</p>
                  <span className="rounded-xl bg-blue-700 px-3 py-1 text-lg font-extrabold text-white">{match.match_score}%</span>
                </div>
                <div className="mt-2"><EligibilityBadge status={match.eligibility_status} /></div>
                <ul className="mt-2.5 space-y-1">
                  {match.reasons.map((r) => <li key={r} className="text-xs text-slate-600">• {r}</li>)}
                </ul>
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold text-slate-500">
                  <span className="rounded-lg bg-slate-100 px-2 py-1">Akademik {match.breakdown.academic}/35</span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1">Jenjang+Lokasi {match.breakdown.track_location}/20</span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1">Syarat {match.breakdown.mandatory.toFixed(1)}/25</span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1">Minat {match.breakdown.interest}/10</span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1">Prestasi {match.breakdown.achievement}/10</span>
                </div>
                <p className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-700">Lihat detail & mulai misi <ArrowRight size={13} /></p>
              </div>
            </div>
          </Link>
        ))}
      </div>
      <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500"><Sparkles size={13} /> Skor dihitung ulang otomatis saat profil atau misi berubah.</div>
    </div>
  );
}
