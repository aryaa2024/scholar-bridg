'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { BookOpen, CalendarDays, MapPin, Search, Sparkles } from 'lucide-react';
import { Badge, EmptyState, PageHeader } from '@/components/ui';
import { useStore } from '@/lib/store';
import { calculateMatch, compareRecommendations, mandatoryStats } from '@/lib/matching';

export default function CatalogPage() {
  const { db, currentUser } = useStore();
  const [q, setQ] = useState('');
  const [track, setTrack] = useState<'all' | 'smp' | 'sma_smk'>('all');
  const [category, setCategory] = useState('all');
  const [deadline, setDeadline] = useState<'all' | '7' | '30'>('all');

  const profile = currentUser ? db.profiles.find((p) => p.user_id === currentUser.id) : undefined;
  const myMissions = db.missions.filter((m) => m.student_user_id === currentUser?.id);

  const programs = useMemo(() => {
    const list = db.scholarships
      .filter((s) => s.status === 'published' && db.providers.find((p) => p.id === s.provider_id)?.verification_status === 'verified')
      .filter((s) => track === 'all' || s.track_target === track)
      .filter((s) => category === 'all' || s.category === category)
      .filter((s) => {
        if (deadline === 'all') return true;
        const days = (new Date(s.deadline_at).getTime() - Date.now()) / 86400000;
        return deadline === '7' ? days <= 7 : days <= 30;
      })
      .filter((s) => {
        const text = `${s.title} ${s.summary} ${s.location_scope.join(' ')} ${s.interest_tags.join(' ')}`.toLowerCase();
        return text.includes(q.trim().toLowerCase());
      });
    if (!profile) return list.map((scholarship) => ({ scholarship, match: null }));
    return list
      .map((s) => {
        const reqs = db.requirements.filter((r) => r.scholarship_id === s.id);
        const stats = mandatoryStats(reqs, myMissions);
        return {
          scholarship: s,
          match: calculateMatch({
            profile,
            scholarship: s,
            mandatoryTotal: stats.total,
            mandatoryDone: stats.done,
          }),
        };
      })
      .sort(compareRecommendations);
  }, [db, q, track, category, deadline, profile, myMissions]);

  const categories = Array.from(new Set(db.scholarships.map((s) => s.category)));

  return (
    <div className="space-y-5">
      <PageHeader title="Katalog Beasiswa" subtitle="Hanya program published dari penyedia terverifikasi" />

      <div className="card space-y-3 !p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input className="input !pl-9" placeholder="Cari nama program, lokasi, atau minat..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <select className="input !w-auto flex-1" value={track} onChange={(e) => setTrack(e.target.value as typeof track)}>
            <option value="all">Semua Jenjang</option><option value="smp">SMP</option><option value="sma_smk">SMA / SMK</option>
          </select>
          <select className="input !w-auto flex-1" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="all">Semua Kategori</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className="input !w-auto flex-1" value={deadline} onChange={(e) => setDeadline(e.target.value as typeof deadline)}>
            <option value="all">Semua Tenggat</option><option value="7">≤ 7 hari</option><option value="30">≤ 30 hari</option>
          </select>
        </div>
      </div>

      {programs.length === 0 ? (
        <EmptyState icon={<BookOpen size={22} />} title="Tidak ada program yang cocok" desc="Coba ubah kata kunci atau filter pencarian." />
      ) : (
        <div className="space-y-3">
          {programs.map(({ scholarship: s, match }) => (
            <Link key={s.id} href={`/katalog/${s.id}`} className="card block hover:border-blue-300">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={s.track_target === 'smp' ? 'sky' : 'blue'}>{s.track_target === 'smp' ? 'SMP' : 'SMA/SMK'}</Badge>
                    <Badge>{s.category}</Badge>
                    <Badge tone={s.registration_mode === 'internal' ? 'green' : 'amber'}>{s.registration_mode === 'internal' ? 'Daftar Internal' : 'Jalur Eksternal'}</Badge>
                  </div>
                  <h2 className="mt-2 font-extrabold text-slate-900">{s.title}</h2>
                  <p className="muted mt-1 line-clamp-2">{s.summary}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-500">
                    <span className="flex items-center gap-1"><MapPin size={13} /> {s.location_scope.slice(0, 3).join(', ')}{s.location_scope.length > 3 ? ' +' + (s.location_scope.length - 3) : ''}</span>
                    <span className="flex items-center gap-1"><CalendarDays size={13} /> Tenggat {new Date(s.deadline_at).toLocaleDateString('id-ID', { dateStyle: 'medium' })}</span>
                    {s.min_avg_score > 0 && <span className="flex items-center gap-1"><Sparkles size={13} /> Min. nilai {s.min_avg_score}</span>}
                  </div>
                </div>
                {match && (
                  <div className="rounded-2xl bg-[#EFF6FF] px-3.5 py-2 text-center">
                    <p className="text-2xl font-extrabold text-[#1D4ED8]">{match.match_score}%</p>
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Skor Cocok</p>
                  </div>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
