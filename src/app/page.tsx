'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, Check, Layers, ShieldCheck } from 'lucide-react';
import { Avatar, LogoSVG } from '@/components/ui';
import { useStore } from '@/lib/store';

const FEATURES = [
  { title: 'Cek kecocokan', desc: 'Lihat syarat yang sudah terpenuhi sebelum mulai.', cls: 'bg-brandsoft text-brand', icon: Check },
  { title: 'Misi persyaratan', desc: 'Unggah berkas satu per satu dengan progres jelas.', cls: 'bg-accentsoft text-warning', icon: Layers },
  { title: 'Pengingat tenggat', desc: 'Notifikasi in-app H-7, H-3, dan H-1 tanpa panik.', cls: 'bg-infobg text-info', icon: Bell },
];

const SMA_AVATAR = { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0D47E1', accessory: 'glasses', bg: '#FF6D5E', hairStyle: 'bob' as const };
const SMP_AVATAR = { skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0E8F5B', accessory: 'glasses', bg: '#FFD014', hairStyle: 'spiky' as const };

export default function LandingPage() {
  const { currentUser } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (!currentUser) return;
    const dest = currentUser.role === 'student' ? '/dashboard' : currentUser.role === 'provider' ? '/penyedia' : '/admin';
    router.replace(dest);
  }, [currentUser, router]);

  return (
    <div className="min-h-screen bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoSVG size={34} />
            <span className="font-display text-lg font-bold text-ink">Scholar Bridge</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/masuk" className="btn-base btn-outline px-4 text-xs">Masuk</Link>
            <Link href="/masuk?mode=register" className="btn-base btn-brand px-4 text-xs">Daftar</Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14">
        <div className="mb-12 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7" data-stagger>
            <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-brandsoft px-3 py-1 text-xs font-bold text-brand">
              <span className="h-2 w-2 rounded-full bg-accent" /> Untuk siswa SMP &amp; SMA/SMK di Jakarta
            </span>
            <h1 className="t-display text-ink">Beasiswa yang cocok buatmu, sampai terkirim</h1>
            <p className="t-base mt-4 max-w-xl text-txtsecondary">
              Cek syarat yang sudah terpenuhi, kerjakan misi persyaratan satu per satu, dan pantau tenggat lewat pengingat.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/masuk?mode=register&track=smp" className="btn-base btn-accent px-5 text-sm">Daftar sebagai SMP</Link>
              <Link href="/masuk?mode=register&track=sma" className="btn-base btn-brand px-5 text-sm">Daftar sebagai SMA/SMK</Link>
            </div>
          </div>

          <div className="sb-card p-6 text-center lg:col-span-5" data-stagger>
            <div className="mb-5 flex justify-center gap-4">
              <Avatar cfg={SMP_AVATAR} size={96} className="!rounded-2xl" />
              <Avatar cfg={SMA_AVATAR} size={96} className="!rounded-2xl" />
            </div>
            <div className="mb-2 flex justify-between rounded-xl bg-brandsoft p-3 text-xs font-bold">
              <span>Beasiswa Cakrawala</span><span className="tabular-nums text-brand">92% cocok</span>
            </div>
            <div className="flex justify-between rounded-xl bg-accentsoft p-3 text-xs font-bold">
              <span>Tenggat berkas</span><span className="tabular-nums text-warning">15 Feb 2027</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="sb-card p-5" data-stagger>
              <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${f.cls}`}><f.icon size={20} /></div>
              <h3 className="t-h3 text-ink">{f.title}</h3>
              <p className="t-sm mt-1 text-txtsecondary">{f.desc}</p>
            </div>
          ))}
        </div>

        <div className="sb-card mt-8 flex flex-col items-start justify-between gap-3 p-5 sm:flex-row sm:items-center" data-stagger>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-successbg text-success"><ShieldCheck size={20} /></div>
            <div>
              <p className="t-h3 text-ink">Demo UAS siap dicoba</p>
              <p className="t-sm text-txtsecondary">Akun siswa (&lt;18 &amp; ≥18), penyedia, dan admin tersedia dengan satu klik di halaman masuk.</p>
            </div>
          </div>
          <Link href="/masuk" className="btn-base btn-brand px-5 text-xs">Buka Halaman Masuk</Link>
        </div>
      </main>
    </div>
  );
}
