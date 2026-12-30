'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ArrowRight, ArrowUpRight, Bell, Bot, CalendarDays, ChevronRight } from 'lucide-react';
import { Avatar, Badge, StatusBadge } from '@/components/ui';
import { ageFromBirthDate, calcProfileCompletion, calculateMatch, compareRecommendations, mandatoryStats } from '@/lib/matching';
import { useStore } from '@/lib/store';

export default function DashboardPage() {
  const { currentUser, db } = useStore();
  const router = useRouter();
  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser) return null;

  const profile = db.profiles.find((p) => p.user_id === currentUser.id);
  const published = db.scholarships.filter((s) => s.status === 'published');
  const myMissions = db.missions.filter((m) => m.student_user_id === currentUser.id);
  const myApps = db.applications.filter((a) => a.student_user_id === currentUser.id);
  const myNotifs = db.notifications.filter((n) => n.user_id === currentUser.id && !n.read_at);
  const age = ageFromBirthDate(profile?.birth_date ?? null);
  const consent = db.consents.find((c) => c.student_user_id === currentUser.id && c.status === 'approved' && new Date(c.expires_at) > new Date());
  const needsGuardian = age !== null && age < 18 && !consent;
  const isSmp = profile?.track === 'smp';

  const recs = published
    .map((s) => {
      const reqs = db.requirements.filter((r) => r.scholarship_id === s.id);
      const stats = mandatoryStats(reqs, myMissions);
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

  const top = recs.slice(0, 2);
  const completion = profile ? calcProfileCompletion(profile) : 0;
  const doneCount = myMissions.filter((m) => m.status === 'done').length;
  const missionPct = myMissions.length ? Math.round((doneCount / myMissions.length) * 100) : 0;
  const nextMission = myMissions.find((m) => m.status !== 'done');
  const nextScholarship = published.find((s) => s.id === nextMission?.scholarship_id);
  const upcoming = published.filter((s) => new Date(s.deadline_at) >= new Date()).sort((a, b) => +new Date(a.deadline_at) - +new Date(b.deadline_at))[0];
  const daysLeft = upcoming ? Math.max(0, Math.ceil((+new Date(upcoming.deadline_at) - Date.now()) / 86400000)) : 0;
  const matchingCount = recs.filter((r) => r.match.eligibility_status === 'eligible' || r.match.eligibility_status === 'near_eligible').length;

  const chartPoints = [
    [40, 102, 'Okt', 'Profil & sekolah'],
    [220, 88, 'Nov', 'Rapor & nilai'],
    [410, 48, 'Des', 'Draf dokumen'],
    [560, 34, 'Jan', 'Siap kirim'],
  ] as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between" data-stagger>
        <div>
          <h1 className="t-h1 text-ink">Halo, {currentUser.full_name.split(' ')[0]}!</h1>
          <p className="t-sm mt-0.5 text-txtsecondary">
            {profile?.track === 'smp' ? 'SMP' : 'SMA/SMK'} · {profile?.school_name || 'Lengkapi sekolah'} · {matchingCount} beasiswa cocok untukmu
          </p>
        </div>
        <Link href="/profil" className="btn-base btn-outline self-start px-4 text-xs">Ubah karakter</Link>
      </div>

      {needsGuardian && (
        <div className="rounded-2xl border border-warning/30 bg-warningbg p-4" data-stagger>
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-white p-2 text-warning"><Bell size={18} /></div>
            <div className="flex-1">
              <p className="text-sm font-bold text-warning">Izin wali belum disetujui (F14)</p>
              <p className="mt-0.5 text-xs leading-relaxed text-ink">Karena usiamu {age} tahun, pendaftaran internal belum bisa dikirim sebelum wali menyetujui. Tautan simulasi email wali tersedia di halaman Profil.</p>
              <Link href="/profil" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-brand underline">Buka Izin Wali <ArrowRight size={13} /></Link>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Link href="/profil" className={`col-span-2 flex items-center justify-between gap-2 rounded-2xl p-4 text-left transition-transform active:scale-95 sm:col-span-1 sm:flex-col sm:items-start ${isSmp ? 'bg-success text-white' : 'bg-accent text-ink'}`} data-stagger>
              <Avatar cfg={profile?.avatar_config_json} size={56} className="!rounded-xl" />
              <div>
                <div className="font-display text-lg font-bold leading-tight">{matchingCount} Cocok</div>
                <div className="text-[11px] font-bold underline opacity-90">Ubah karakter</div>
              </div>
            </Link>
            <Link href="/misi" className="flex flex-col justify-between rounded-2xl bg-brand p-4 text-white" data-stagger>
              <div className="font-display text-3xl font-bold tabular-nums">{myMissions.length}</div>
              <div className="t-xs font-semibold text-blue-100">Total misi</div>
            </Link>
            <Link href="/misi" className="flex flex-col justify-between rounded-2xl bg-accent p-4 text-ink" data-stagger>
              <div className="font-display text-3xl font-bold tabular-nums">{doneCount}</div>
              <div className="t-xs font-bold">Selesai</div>
            </Link>
            <Link href="/pendaftaran" className="flex flex-col justify-between rounded-2xl bg-skybrand p-4 text-ink" data-stagger>
              <div className="font-display text-3xl font-bold tabular-nums">{myApps.length}</div>
              <div className="t-xs font-bold">Pendaftaran</div>
            </Link>
          </div>

          <div className="sb-card p-5" data-stagger>
            <div className="mb-3 flex items-start justify-between">
              <div>
                <div className="font-display text-3xl font-bold tabular-nums text-ink">{completion}%</div>
                <div className="t-xs text-txtsecondary">Kelengkapan profil · Progres misi {missionPct}%</div>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${needsGuardian ? 'bg-warningbg text-warning' : 'bg-successbg text-success'}`}>
                {needsGuardian ? 'Perlu izin wali' : 'Jalur aman'}
              </span>
            </div>
            <svg viewBox="0 0 600 155" className="h-36 w-full overflow-visible" aria-label="Grafik progres misi">
              <line x1="20" y1="120" x2="580" y2="120" stroke="#D9E1F0" strokeWidth="1.5" />
              <path d="M40 102 C130 78, 175 100, 230 88 C305 66, 355 40, 420 48 C480 56, 520 38, 560 34 L560 120 L40 120 Z" fill="#EAF0FF" opacity="0.8" />
              <path className="chart-draw" d="M40 102 C130 78, 175 100, 230 88 C305 66, 355 40, 420 48 C480 56, 520 38, 560 34" fill="none" stroke="#0D47E1" strokeWidth="3.5" strokeLinecap="round" />
              {chartPoints.map(([x, y, m, info], i) => (
                <g key={m}>
                  <circle cx={x} cy={y} r={i === 3 ? 8 : 6} fill={i === 3 ? '#FFD014' : '#FFFFFF'} stroke="#0D47E1" strokeWidth="3" />
                  <text x={x - 12} y="144" fill={i === 3 ? '#0F172A' : '#64748B'} fontSize="12" fontWeight="700" fontFamily="Figtree">{m}</text>
                  <title>{`${m}: ${info}`}</title>
                </g>
              ))}
            </svg>
          </div>
        </div>

        <div className="flex flex-col space-y-3 lg:col-span-4">
          <div className="sb-card flex items-center justify-between gap-3 p-4" data-stagger>
            <div>
              <div className="text-[11px] font-bold text-warning">MISI BERIKUTNYA</div>
              <div className="text-sm font-bold text-ink">{nextMission ? 'Lengkapi syarat beasiswa' : 'Semua misi selesai'}</div>
              <div className="t-xs text-txtsecondary">{nextScholarship?.title ?? 'Siap kirim pendaftaran'}</div>
            </div>
            <Link href="/misi" className="btn-base btn-outline !min-h-[36px] px-3 text-xs">{nextMission ? 'Kerjakan' : 'Lihat'}</Link>
          </div>
          <div className="sb-card flex items-center justify-between gap-3 p-4" data-stagger>
            <div>
              <div className="text-[11px] font-bold text-brand">TENGGAT TERDEKAT</div>
              <div className="font-display text-lg font-bold tabular-nums text-ink">
                {upcoming ? new Date(upcoming.deadline_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Tidak ada'}
              </div>
            </div>
            {upcoming && <span className="rounded-full bg-warningbg px-3 py-1 text-xs font-bold tabular-nums text-warning">H-{daysLeft}</span>}
          </div>
          <Link href="/misi" className="btn-base btn-brand mt-auto w-full !min-h-[64px] justify-between px-5 text-left" data-stagger>
            <div>
              <div className="font-display text-base font-bold">Lanjutkan misi</div>
              <div className="text-xs font-normal text-blue-100">{doneCount}/{myMissions.length} selesai</div>
            </div>
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-ink"><ArrowUpRight size={18} /></span>
          </Link>
        </div>
      </div>

      <section data-stagger>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title">Rekomendasi Teratas (F04)</h2>
          <Link href="/rekomendasi" className="text-xs font-bold text-brand">Lihat semua →</Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {top.map(({ scholarship: s, match }) => (
            <Link key={s.id} href={`/katalog/${s.id}`} className="sb-card sb-card-interactive p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-bold text-ink">{s.title}</p>
                <span className="rounded-xl bg-brand px-2.5 py-1 text-sm font-extrabold text-white">{match.match_score}%</span>
              </div>
              <p className="muted mt-1 line-clamp-2">{s.summary}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={match.eligibility_status} />
                <span className="text-[11px] font-semibold text-txtmuted">Tenggat {new Date(s.deadline_at).toLocaleDateString('id-ID')}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2" data-stagger>
        <Link href="/chat" className="sb-card flex items-center gap-3 p-4 hover:border-brand/40">
          <div className="rounded-xl bg-brandsoft p-2.5 text-brand"><Bot size={20} /></div>
          <div className="flex-1"><p className="text-sm font-bold text-ink">Tanya Asisten Beasiswa</p><p className="text-xs text-txtsecondary">Jawaban dari data program + sumber</p></div>
          <ChevronRight size={16} className="text-txtmuted" />
        </Link>
        <Link href="/timeline" className="sb-card flex items-center gap-3 p-4 hover:border-brand/40">
          <div className="rounded-xl bg-successbg p-2.5 text-success"><CalendarDays size={20} /></div>
          <div className="flex-1"><p className="text-sm font-bold text-ink">Timeline &amp; Pengingat</p><p className="text-xs text-txtsecondary">{myNotifs.length} notifikasi belum dibaca</p></div>
          <ChevronRight size={16} className="text-txtmuted" />
        </Link>
      </div>

      <div className="flex flex-wrap gap-2" data-stagger>
        <Badge tone="blue">Profil {completion}%</Badge>
        <Badge tone="green">Berkas aktif tersimpan</Badge>
        <Badge tone="amber">Siswa hanya melihat data sendiri</Badge>
      </div>
    </div>
  );
}
