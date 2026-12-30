'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Copy, Mail, Save, ShieldCheck, UserRound } from 'lucide-react';
import { Avatar, Badge, PageHeader, StatusBadge } from '@/components/ui';
import { ageFromBirthDate, calcProfileCompletion } from '@/lib/matching';
import { BizError, useStore } from '@/lib/store';
import type { AvatarConfig, Track } from '@/lib/types';

const INTERESTS = ['akademik', 'sains', 'teknologi', 'coding', 'literasi', 'kepemimpinan', 'seni', 'budaya', 'olahraga'];
const AVATAR_PRESETS: { label: string; cfg: AvatarConfig }[] = [
  { label: 'Nadia · SMA', cfg: { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0D47E1', accessory: 'glasses', bg: '#FF6D5E', hairStyle: 'bob' } },
  { label: 'Raka · SMP', cfg: { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0E8F5B', accessory: 'glasses', bg: '#FFD014', hairStyle: 'spiky' } },
  { label: 'Mahkota Juara', cfg: { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0D47E1', accessory: 'crown', bg: '#8CD8FF', hairStyle: 'bob' } },
  { label: 'Headphone', cfg: { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0E8F5B', accessory: 'headphones', bg: '#FF6D5E', hairStyle: 'short' } },
  { label: 'Syal Kreatif', cfg: { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0D47E1', accessory: 'scarf', bg: '#FFF7D1', hairStyle: 'short' } },
];

export default function ProfilePage() {
  const { currentUser, db, updateProfile, updateAvatar, requestGuardianConsent, resendGuardianConsent, resetDemo } = useStore();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('wali@demo.scholarbridge.id');
  const [guardianName, setGuardianName] = useState('Ibu Siti Pratami');
  const [copied, setCopied] = useState(false);

  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser) return null;

  const p = db.profiles.find((x) => x.user_id === currentUser.id);
  if (!p) return null;
  const age = ageFromBirthDate(p.birth_date);
  const consents = db.consents.filter((c) => c.student_user_id === currentUser.id);
  const latest = consents[0];

  const patch = (x: Partial<typeof p>) => { updateProfile(x); setSaved(true); };

  return (
    <div className="space-y-5">
      <PageHeader title="Profil & Avatar (F01, F11a)" subtitle="5 komponen profil · masing-masing bernilai 20%" />

      <div className="card !p-5">
        <div className="flex items-center gap-4">
          <Avatar cfg={p.avatar_config_json} size={80} />
          <div className="flex-1">
            <p className="font-extrabold text-slate-900">{currentUser.full_name}</p>
            <p className="muted">{currentUser.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone={p.track === 'smp' ? 'sky' : 'blue'}>{p.track === 'smp' ? 'SMP' : 'SMA/SMK'}</Badge>
              {age !== null && <Badge tone={age < 18 ? 'amber' : 'green'}>Usia {age} tahun</Badge>}
              <Badge tone="green">{calcProfileCompletion(p)}% lengkap</Badge>
            </div>
          </div>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <p className="label">Pilih Avatar Dasar (F11a)</p>
          <div className="flex flex-wrap gap-2">
            {AVATAR_PRESETS.map((a) => (
              <button key={a.label} onClick={() => { updateAvatar(a.cfg); setSaved(true); }}
                className={`flex flex-col items-center gap-1 rounded-xl border-2 p-1.5 text-[10px] font-bold ${JSON.stringify(p.avatar_config_json) === JSON.stringify(a.cfg) ? 'border-blue-700 bg-blue-50 text-blue-800' : 'border-slate-200 text-slate-500'}`}>
                <Avatar cfg={a.cfg} size={48} /> {a.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="card space-y-4 !p-5">
        <div className="flex items-center justify-between">
          <h2 className="section-title flex items-center gap-2"><UserRound size={18} className="text-blue-700" /> Data Diri & Akademik</h2>
          {saved && <span className="flex items-center gap-1 text-xs font-bold text-emerald-700"><CheckCircle2 size={14} /> Tersimpan</span>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Jenjang (20%)</label>
            <select className="input" value={p.track} onChange={(e) => patch({ track: e.target.value as Track })}>
              <option value="smp">SMP</option><option value="sma_smk">SMA / SMK</option>
            </select>
          </div>
          <div>
            <label className="label">Tanggal Lahir</label>
            <input type="date" className="input" value={p.birth_date ?? ''} onChange={(e) => patch({ birth_date: e.target.value || null })} />
          </div>
          <div>
            <label className="label">Nama Sekolah (20%)</label>
            <input className="input" value={p.school_name} onChange={(e) => patch({ school_name: e.target.value })} placeholder="Contoh: SMAN 8 Jakarta" />
          </div>
          <div>
            <label className="label">Kota / Wilayah (untuk F04 lokasi)</label>
            <select className="input" value={p.city} onChange={(e) => patch({ city: e.target.value })}>
              <option value="">-- Pilih --</option>
              {['Jakarta Pusat', 'Jakarta Selatan', 'Jakarta Barat', 'Jakarta Timur', 'Jakarta Utara', 'Kepulauan Seribu'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Rata-rata Nilai Rapor 0–100 (20%)</label>
            <input type="number" min={0} max={100} step="0.1" className="input" value={p.avg_score ?? ''} onChange={(e) => patch({ avg_score: e.target.value === '' ? null : Number(e.target.value) })} placeholder="Kosongkan jika belum ada" />
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700">
              <input type="checkbox" checked={p.is_gap_year} onChange={(e) => patch({ is_gap_year: e.target.checked })} /> Gap Year / Lulusan
            </label>
          </div>
        </div>
        <div>
          <label className="label">Minat (20%) — pilih satu atau lebih</label>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((t) => {
              const active = p.interests.includes(t);
              return <button key={t} type="button" onClick={() => patch({ interests: active ? p.interests.filter((x) => x !== t) : [...p.interests, t] })}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${active ? 'bg-blue-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{active ? '✓ ' : ''}{t}</button>;
            })}
          </div>
        </div>
        <div>
          <label className="label">Prestasi (20%)</label>
          <div className="space-y-2">
            {p.achievements_json.map((a, i) => (
              <div key={i} className="flex gap-2">
                <input className="input flex-1" value={a.title} placeholder="Nama prestasi" onChange={(e) => {
                  const next = [...p.achievements_json]; next[i] = { ...a, title: e.target.value }; patch({ achievements_json: next });
                }} />
                <select className="input !w-36" value={a.category} onChange={(e) => {
                  const next = [...p.achievements_json]; next[i] = { ...a, category: e.target.value }; patch({ achievements_json: next });
                }}>
                  {['akademik', 'sains', 'teknologi', 'olahraga', 'seni', 'kepemimpinan'].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button type="button" onClick={() => patch({ achievements_json: p.achievements_json.filter((_, x) => x !== i) })} className="btn-ghost !px-2 text-rose-600">×</button>
              </div>
            ))}
            <button type="button" onClick={() => patch({ achievements_json: [...p.achievements_json, { title: '', category: 'akademik' }] })} className="btn-ghost !py-1.5 text-xs">+ Tambah Prestasi</button>
          </div>
        </div>
      </div>

      <div className="card !p-5">
        <h2 className="section-title flex items-center gap-2"><ShieldCheck size={18} className="text-amber-600" /> Persetujuan Orang Tua / Wali (F14)</h2>
        <p className="muted mt-1">
          {age !== null && age < 18
            ? `Usia Anda ${age} tahun (< 18 tahun): izin wali WAJIB sebelum mengirim pendaftaran internal.`
            : 'Usia Anda ≥ 18 tahun: kewajiban izin wali dilewati otomatis (tetap dapat mengundang wali secara opsional).'}
        </p>
        {err && <div className="mt-3 rounded-xl bg-rose-50 p-2.5 text-xs font-semibold text-rose-700">{err}</div>}

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div><label className="label">Nama Wali</label><input className="input" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} /></div>
          <div><label className="label">Email Wali (tidak boleh sama dengan email siswa)</label><input type="email" className="input" value={guardianEmail} onChange={(e) => setGuardianEmail(e.target.value)} /></div>
        </div>
        <button className="btn-primary mt-3 !py-2 text-xs" onClick={() => {
          setErr('');
          try { requestGuardianConsent(guardianEmail, guardianName); } catch (e) { setErr(e instanceof BizError ? e.message : 'Gagal.'); }
        }}><Mail size={14} /> Kirim Tautan Izin (Simulasi Email)</button>

        {latest && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs">
                <p className="font-bold text-slate-800">Pengajuan terakhir · {latest.guardian_name} ({latest.guardian_email})</p>
                <p className="text-slate-500">Dibuat {new Date(latest.created_at).toLocaleString('id-ID')} · Kedaluwarsa {new Date(latest.expires_at).toLocaleDateString('id-ID')} · Kirim ulang {latest.resend_count}/3</p>
              </div>
              <StatusBadge status={latest.status} />
            </div>
            {latest.status === 'pending' && (
              <div className="mt-3 space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-amber-800"><BellRing size={14} /> Simulasi email wali — tautan sekali pakai ditampilkan di layar:</p>
                <div className="flex flex-wrap items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-white px-3 py-2 text-xs text-blue-800 border border-slate-200">
                    {typeof window !== 'undefined' ? `${window.location.origin}/izin-wali/${latest.token}` : `/izin-wali/${latest.token}`}
                  </code>
                  <button className="btn-ghost !py-1.5 text-xs" onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/izin-wali/${latest.token}`); setCopied(true);
                  }}><Copy size={13} /> {copied ? 'Tersalin' : 'Salin'}</button>
                  <Link href={`/izin-wali/${latest.token}`} className="btn-primary !py-1.5 text-xs">Buka sebagai Wali →</Link>
                </div>
                <button className="text-xs font-bold text-blue-700 underline" onClick={() => { setErr(''); try { resendGuardianConsent(latest.id); } catch (e) { setErr(e instanceof BizError ? e.message : 'Gagal.'); } }}>
                  Kirim ulang tautan (cooldown 1 jam, maks. 3×)
                </button>
              </div>
            )}
          </div>
        )}
        <button className="mt-4 text-xs font-semibold text-slate-500 underline" onClick={() => { resetDemo(); router.push('/masuk'); }}>Reset data demo ke kondisi awal</button>
      </div>
    </div>
  );
}
