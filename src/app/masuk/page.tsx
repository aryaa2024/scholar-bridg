'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Eye, EyeOff, Play, Shield, Sparkles, UserRound } from 'lucide-react';
import { Avatar, GoogleGIcon, LogoSVG } from '@/components/ui';
import { replayBridgeSplash } from '@/components/BridgeSplash';
import { BizError, useStore } from '@/lib/store';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '@/lib/seed';
import type { Track } from '@/lib/types';

type AuthRole = 'pengguna' | 'penyedia' | 'admin';

const NADIA_AVATAR = { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0D47E1', accessory: 'glasses', bg: '#FF6D5E', hairStyle: 'bob' as const };
const RAKA_AVATAR = { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0E8F5B', accessory: 'glasses', bg: '#FFD014', hairStyle: 'spiky' as const };

function pwStrength(pw: string) {
  let s = 0;
  if (pw.length >= 6) s++;
  if (pw.length >= 10 && /[A-Z]/.test(pw)) s++;
  if (pw.length >= 10 && /[0-9!@#$]/.test(pw)) s++;
  return s;
}

export default function AuthPage() {
  const { login, register, currentUser } = useStore();
  const router = useRouter();

  const [role, setRole] = useState<AuthRole>('pengguna');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState(DEMO_ACCOUNTS.studentAdult);
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [fullName, setFullName] = useState('');
  const [track, setTrack] = useState<Track>('sma_smk');
  const [birthDate, setBirthDate] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setMode(q.get('mode') === 'register' ? 'register' : 'login');
    if (q.get('track') === 'smp') setTrack('smp');
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    router.replace(currentUser.role === 'student' ? '/dashboard' : currentUser.role === 'provider' ? '/penyedia' : '/admin');
  }, [currentUser, router]);

  const switchRole = (next: AuthRole) => {
    setRole(next);
    setError('');
    if (next === 'pengguna') setEmail(DEMO_ACCOUNTS.studentAdult);
    if (next === 'penyedia') setEmail(DEMO_ACCOUNTS.provider);
    if (next === 'admin') setEmail(DEMO_ACCOUNTS.admin);
    setPassword(DEMO_PASSWORD);
  };

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (mode === 'login' || role === 'admin') {
        login(email, password);
        router.push(role === 'admin' || email === DEMO_ACCOUNTS.admin ? '/admin'
          : role === 'penyedia' || email === DEMO_ACCOUNTS.provider ? '/penyedia'
          : '/dashboard');
      } else {
        register(fullName, email, password, track, birthDate);
        router.push('/dashboard');
      }
    } catch (err) {
      setError(err instanceof BizError ? err.message : 'Terjadi kesalahan.');
    }
  };

  const quickLogin = (mail: string, dest: string) => {
    setError('');
    try {
      login(mail, DEMO_PASSWORD);
      router.push(dest);
    } catch (err) {
      setError(err instanceof BizError ? err.message : 'Gagal masuk.');
    }
  };

  const isAdmin = role === 'admin';
  const leftBg = isAdmin ? 'bg-adminbg' : role === 'penyedia' ? 'bg-[#096340]' : 'bg-brand';
  const headline = isAdmin
    ? <>Jaga <span className="text-accent">Verifikasi</span> &amp; Keamanan Platform.</>
    : role === 'penyedia'
    ? <>Temukan Penerima <span className="text-accent">Paling Tepat</span>.</>
    : <>Jembatan <span className="text-accent">Impian</span> menuju Beasiswa Pertamamu.</>;
  const desc = isAdmin
    ? 'Verifikasi legalitas yayasan penyedia, moderasi laporan chat, dan jaga kualitas informasi beasiswa.'
    : role === 'penyedia'
    ? 'Publikasikan program, kelola alur seleksi, dan temukan talenta pelajar siap berprestasi.'
    : 'Cek kecocokan beasiswa, kerjakan misi persyaratan satu per satu, dan pantau semua tenggat tanpa panik.';
  const strength = pwStrength(password);
  const pwColors = ['bg-line', 'bg-danger', 'bg-warning', 'bg-success'];

  return (
    <div className="grid min-h-screen w-full grid-cols-1 lg:grid-cols-12">
      {/* LEFT BRAND PANEL */}
      <div className={`${leftBg} brand-grid flex flex-col justify-between p-6 text-white transition-colors duration-300 sm:p-10 lg:col-span-6 lg:p-12`}>
        <div className="flex items-center justify-between gap-3" data-stagger>
          <button type="button" onClick={() => router.push('/')} className="flex items-center gap-2.5 text-left">
            <LogoSVG size={38} />
            <div>
              <div className="font-display text-lg font-bold leading-none">Scholar Bridge</div>
              <div className="t-xs text-white/75">Platform Beasiswa Indonesia</div>
            </div>
          </button>
          <button type="button" onClick={replayBridgeSplash} className="btn-base !min-h-[36px] rounded-full border border-white/20 bg-white/15 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/25">
            <Play size={12} /> Intro
          </button>
        </div>

        <div className="my-8 lg:my-6">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/15 px-3 py-1 text-xs font-semibold" data-stagger>
            <span className="h-2 w-2 rounded-full bg-accent" />
            {isAdmin ? 'Portal Internal Administrator' : role === 'penyedia' ? 'Portal Mitra & Yayasan' : 'Untuk Pelajar SMP & SMA/SMK'}
          </div>
          <h1 className="t-display max-w-xl text-white" data-stagger>{headline}</h1>
          <p className="t-base mt-4 max-w-md text-white/85" data-stagger>{desc}</p>

          <div className="mt-6 flex flex-wrap gap-3" data-stagger>
            <div className="rounded-2xl border border-white/20 bg-white/12 px-4 py-2.5">
              <div className="font-display text-lg font-bold tabular-nums text-accent">92%</div>
              <div className="text-[11px] text-white/80">Skor kecocokan otomatis</div>
            </div>
            <div className="rounded-2xl border border-white/20 bg-white/12 px-4 py-2.5">
              <div className="font-display text-lg font-bold tabular-nums text-skybrand">5 Beasiswa</div>
              <div className="text-[11px] text-white/80">Aktif di Jakarta · 2027</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-white/15 pt-4" data-stagger>
          <div className="flex -space-x-2">
            <Avatar cfg={NADIA_AVATAR} size={36} className="!rounded-lg" />
            <Avatar cfg={RAKA_AVATAR} size={36} className="!rounded-lg" />
          </div>
          <span className="t-xs font-medium text-white/85">Untuk siswa SMP &amp; SMA/SMK se-Jakarta</span>
        </div>
      </div>

      {/* RIGHT AUTH FORM PANEL */}
      <div className="flex items-center justify-center bg-bg p-5 sm:p-8 lg:col-span-6 lg:p-10">
        <div className="w-full max-w-[440px] sb-card p-6 sm:p-7" data-stagger>
          {isAdmin ? (
            <>
              <button type="button" onClick={() => switchRole('pengguna')} className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-txtsecondary hover:text-ink">
                <ArrowLeft size={14} /> Kembali ke Pengguna / Penyedia
              </button>
              <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-adminbg p-3 text-white">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15"><Shield size={18} /></div>
                <div>
                  <div className="text-xs font-bold">Mode Administrator</div>
                  <div className="text-[11px] text-slate-300">Verifikasi penyedia &amp; moderasi laporan</div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="morph-pill-track mb-4 grid-cols-2">
                <div className="morph-pill-thumb w-[calc(50%-4px)]" style={{ transform: role === 'penyedia' ? 'translateX(100%)' : 'translateX(0)' }} />
                <button type="button" onClick={() => switchRole('pengguna')} className="relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold">
                  <UserRound size={15} className={role === 'pengguna' ? 'text-brand' : 'text-txtmuted'} />
                  <span className={role === 'pengguna' ? 'text-brand' : 'text-txtsecondary'}>Pengguna</span>
                </button>
                <button type="button" onClick={() => switchRole('penyedia')} className="relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-sm font-bold">
                  <Building2 size={15} className={role === 'penyedia' ? 'text-success' : 'text-txtmuted'} />
                  <span className={role === 'penyedia' ? 'text-success' : 'text-txtsecondary'}>Penyedia</span>
                </button>
              </div>

              <div className="morph-pill-track mb-5 !p-1 grid-cols-2">
                <div className="morph-pill-thumb w-[calc(50%-4px)]" style={{ transform: mode === 'register' ? 'translateX(100%)' : 'translateX(0)' }} />
                <button type="button" onClick={() => { setMode('login'); setError(''); }} className={`relative z-10 py-2 text-xs font-bold ${mode === 'login' ? 'text-ink' : 'text-txtmuted'}`}>Masuk</button>
                <button type="button" onClick={() => { setMode('register'); setEmail(''); setPassword(''); setError(''); }} className={`relative z-10 py-2 text-xs font-bold ${mode === 'register' ? 'text-ink' : 'text-txtmuted'}`}>Daftar</button>
              </div>
            </>
          )}

          <h2 className="t-h2 text-ink">
            {isAdmin ? 'Masuk Panel Admin' : role === 'penyedia'
              ? (mode === 'login' ? 'Masuk akun penyedia' : 'Daftarkan organisasi')
              : (mode === 'login' ? 'Masuk ke akunmu' : 'Buat akun Scholar Bridge')}
          </h2>
          <p className="t-sm mb-4 mt-1 text-txtsecondary">
            {isAdmin ? 'Akses khusus tim internal.' : role === 'penyedia' ? 'Yayasan nirlaba terverifikasi.' : 'Lanjutkan misimu dan pantau tenggat terdekat.'}
          </p>

          {!isAdmin && (
            <>
              <button type="button" onClick={() => quickLogin(DEMO_ACCOUNTS.studentAdult, '/dashboard')} className="btn-base btn-outline mb-4 w-full text-sm">
                <GoogleGIcon /> Lanjutkan dengan Google
              </button>
              <div className="mb-4 flex items-center gap-3"><div className="h-px flex-1 bg-line" /><span className="t-xs font-semibold text-txtmuted">atau dengan email</span><div className="h-px flex-1 bg-line" /></div>
            </>
          )}

          {error && <div className="mb-4 rounded-xl border border-danger/30 bg-dangerbg px-3 py-2 text-xs font-bold text-danger">{error}</div>}

          <form onSubmit={go} className="space-y-3.5">
            {mode === 'register' && !isAdmin && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">Nama lengkap</label>
                  <input className="sb-input" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Nama sesuai rapor" required />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">Jalur pendidikan</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setTrack('smp')} className={`rounded-xl border-2 px-3 py-2 text-sm font-bold ${track === 'smp' ? 'border-success bg-successbg text-success' : 'border-line bg-sunken text-txtsecondary'}`}>SMP</button>
                    <button type="button" onClick={() => setTrack('sma_smk')} className={`rounded-xl border-2 px-3 py-2 text-sm font-bold ${track === 'sma_smk' ? 'border-brand bg-brandsoft text-brand' : 'border-line bg-sunken text-txtsecondary'}`}>SMA / SMK</button>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-ink">Tanggal lahir <span className="font-normal text-txtmuted">(cek izin wali &lt;18 thn)</span></label>
                  <input type="date" className="sb-input" value={birthDate} onChange={(e) => setBirthDate(e.target.value)} required />
                </div>
              </>
            )}
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">Email</label>
              <input type="email" className="sb-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-ink">Kata sandi</label>
              <div className="relative">
                <input type={showPw ? 'text' : 'password'} className="sb-input !pr-11" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-txtmuted hover:text-ink" aria-label="Tampilkan kata sandi">
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[0, 1, 2].map((i) => <div key={i} className={`h-1.5 rounded-full transition-colors ${strength > i ? pwColors[strength] : 'bg-line'}`} />)}
              </div>
            </div>

            {!isAdmin && (
              <>
                <div className="flex items-center justify-between pt-0.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-txtsecondary"><input type="checkbox" defaultChecked className="h-4 w-4 accent-brand" /> Ingat saya</label>
                  <button type="button" onClick={() => setResetOpen((v) => !v)} className="t-xs font-bold text-brand hover:underline">Lupa kata sandi?</button>
                </div>
                <div className={`accordion-wrap ${resetOpen ? 'is-expanded' : ''}`}>
                  <div className="accordion-inner">
                    <div className="mt-1 flex gap-2 rounded-xl border border-brand/20 bg-brandsoft p-3">
                      <input type="email" placeholder="Email pemulihan" className="sb-input !min-h-[38px] flex-1 text-xs" />
                      <button type="button" onClick={() => setResetSent(true)} className="btn-base btn-brand !min-h-[38px] px-3 text-xs">Kirim</button>
                    </div>
                    {resetSent && <p className="mt-1 text-[11px] font-bold text-success">Tautan pemulihan terkirim (simulasi).</p>}
                  </div>
                </div>
              </>
            )}

            <button type="submit" className={`btn-base mt-2 w-full text-sm ${isAdmin ? 'btn-ink' : role === 'penyedia' ? 'btn-emerald' : 'btn-brand'}`}>
              {isAdmin ? 'Masuk Panel Admin' : mode === 'login' ? 'Masuk' : 'Daftar sekarang'}
            </button>
          </form>

          {!isAdmin && (
            <>
              <div className="mt-5 border-t border-line pt-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-ink"><Sparkles size={14} className="text-brand" /> Akun Demo UAS (klik sekali masuk)</p>
                <p className="mb-3 text-[11px] text-txtmuted">Semua akun memakai kata sandi <code className="rounded bg-sunken px-1 font-bold text-ink">{DEMO_PASSWORD}</code></p>
                <div className="grid grid-cols-1 gap-2">
                  <button type="button" onClick={() => quickLogin(DEMO_ACCOUNTS.student, '/dashboard')} className="btn-base btn-outline w-full !min-h-[38px] justify-start !px-3 text-xs">
                    <span className="rounded-full bg-warningbg px-2 py-0.5 text-[10px] font-bold text-warning">SISWA &lt;18</span> Raka Pratama · izin wali pending
                  </button>
                  <button type="button" onClick={() => quickLogin(DEMO_ACCOUNTS.studentAdult, '/dashboard')} className="btn-base btn-outline w-full !min-h-[38px] justify-start !px-3 text-xs">
                    <span className="rounded-full bg-successbg px-2 py-0.5 text-[10px] font-bold text-success">SISWA ≥18</span> Nadia Putri · skor 88%
                  </button>
                  <button type="button" onClick={() => quickLogin(DEMO_ACCOUNTS.provider, '/penyedia')} className="btn-base btn-outline w-full !min-h-[38px] justify-start !px-3 text-xs">
                    <span className="rounded-full bg-brandsoft px-2 py-0.5 text-[10px] font-bold text-brand">PENYEDIA</span> Yayasan Cakrawala · verified
                  </button>
                </div>
              </div>
              <div className="mt-4 border-t border-line pt-4 text-center">
                <button type="button" onClick={() => switchRole('admin')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-txtmuted transition-colors hover:text-ink">
                  <Shield size={13} /> Login as Administrator
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
