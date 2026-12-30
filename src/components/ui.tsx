'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell, BookOpen, Bot, CalendarDays, ChevronLeft, ClipboardCheck,
  FolderLock, Home, LayoutDashboard, LogOut, Menu, ShieldCheck,
  Sparkles, Target, UserRound,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { roleLabel, useStore } from '@/lib/store';
import type { AvatarConfig, Eligibility } from '@/lib/types';

export function LogoSVG({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Logo Scholar Bridge" className="shrink-0">
      <rect width="40" height="40" rx="11" fill="#0D47E1" />
      <polygon points="20,6.5 29.5,12 20,17 10.5,12" fill="#FFD014" />
      <path d="M8 29C10.8 21.2 15 18 20 18C25 18 29.2 21.2 32 29" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
      <line x1="15" y1="20" x2="15" y2="28.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="20" y1="18.2" x2="20" y2="28.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="25" y1="20" x2="25" y2="28.5" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="7" y1="29" x2="33" y2="29" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

export function GoogleGIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export function Avatar({ cfg, size = 64, className = '' }: { cfg?: AvatarConfig; size?: number; className?: string }) {
  const c: AvatarConfig = cfg ?? {
    skin: '#FCE5D4', hair: '#2A1E17', shirt: '#0D47E1', accessory: 'glasses', bg: '#FF6D5E', hairStyle: 'bob',
  };
  const hairStyle = c.hairStyle ?? 'bob';
  const backHair = hairStyle === 'bob'
    ? <path d="M21 40C21 21 30 14 42 14C54 14 63 21 63 40L65 57H19L21 40Z" fill={c.hair} stroke="#0C1733" strokeWidth="2.2" strokeLinejoin="round" />
    : hairStyle === 'spiky'
    ? <path d="M22 38L16 25L28 24L32 12L42 20L52 12L56 24L68 25L62 38Z" fill={c.hair} stroke="#0C1733" strokeWidth="2.2" strokeLinejoin="round" />
    : <path d="M24 36C24 20 32 15 42 15C52 15 60 20 60 36Z" fill={c.hair} stroke="#0C1733" strokeWidth="2.2" />;
  const frontHair = hairStyle === 'bob'
    ? <path d="M25.5 34C27 22 34 18 42 18C50 18 57 22 58.5 34C54 27 46 25 42 29C37 24 30 27 25.5 34Z" fill={c.hair} />
    : hairStyle === 'spiky'
    ? <path d="M26 32C30 22 36 19 42 22C48 19 54 22 58 32Z" fill={c.hair} />
    : <path d="M26 33C31 24 44 21 57 29C53 20 44 17 34 20Z" fill={c.hair} />;

  const accSvg = c.accessory === 'glasses'
    ? <g stroke="#0C1733" strokeWidth="2.3" fill="none"><circle cx="33.5" cy="40" r="6.8" /><circle cx="50.5" cy="40" r="6.8" /><line x1="40.3" y1="40" x2="43.7" y2="40" /></g>
    : c.accessory === 'crown'
    ? <polygon points="29,21 33,10 38,16 42,8 46,16 51,10 55,21" fill="#FFD014" stroke="#0C1733" strokeWidth="2" strokeLinejoin="round" />
    : c.accessory === 'headphones'
    ? <g><path d="M22 40C22 21 62 21 62 40" stroke="#0C1733" strokeWidth="4" fill="none" strokeLinecap="round" /><rect x="17" y="36" width="8" height="14" rx="4" fill="#FFD014" stroke="#0C1733" strokeWidth="2" /><rect x="59" y="36" width="8" height="14" rx="4" fill="#FFD014" stroke="#0C1733" strokeWidth="2" /></g>
    : c.accessory === 'hat'
    ? <g><path d="M22 27H62" stroke="#0C1733" strokeWidth="2.4" strokeLinecap="round" /><path d="M28 27L31 14H53L56 27Z" fill="#0C1733" stroke="#0C1733" strokeWidth="2" /><rect x="29" y="22" width="26" height="4" fill="#FFD014" /></g>
    : c.accessory === 'scarf'
    ? <g><path d="M28 58C34 62 50 62 56 58L58 68C50 72 34 72 26 68Z" fill="#FFD014" stroke="#0C1733" strokeWidth="2" /><path d="M52 66L60 79L53 81L47 68Z" fill="#FFD014" stroke="#0C1733" strokeWidth="2" /></g>
    : null;

  return (
    <div className={`avatar-frame ${className}`} style={{ background: c.bg, width: size, height: size }}>
      <svg viewBox="0 0 84 84" className="block h-full w-full" xmlns="http://www.w3.org/2000/svg" aria-label="Avatar karakter siswa" role="img">
        <rect width="84" height="84" fill={c.bg} />
        <path d="M13 84C16 63 27 56 42 56C57 56 68 63 71 84Z" fill={c.shirt} stroke="#0C1733" strokeWidth="2.2" />
        <rect x="36" y="50" width="12" height="10" rx="4" fill="#FCE5D4" stroke="#0C1733" strokeWidth="2" />
        {backHair}
        <ellipse cx="42" cy="39" rx="16.5" ry="15.5" fill="#FCE5D4" stroke="#0C1733" strokeWidth="2.2" />
        {frontHair}
        <ellipse cx="30" cy="45.5" rx="3" ry="1.6" fill="#FF9B92" opacity="0.85" />
        <ellipse cx="54" cy="45.5" rx="3" ry="1.6" fill="#FF9B92" opacity="0.85" />
        <ellipse cx="33.5" cy="40" rx="2.3" ry="3.2" fill="#0C1733" />
        <ellipse cx="50.5" cy="40" rx="2.3" ry="3.2" fill="#0C1733" />
        <path d="M38.5 47C40.5 49.4 43.5 49.4 45.5 47" stroke="#0C1733" strokeWidth="2.1" strokeLinecap="round" fill="none" />
        {accSvg}
      </svg>
    </div>
  );
}

export function Badge({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate' | 'blue' | 'sky' | 'green' | 'amber' | 'red' }) {
  const tones = {
    slate: 'bg-sunken text-txtsecondary border border-line',
    blue: 'bg-brandsoft text-brand border border-brand/20',
    sky: 'bg-infobg text-info border border-info/20',
    green: 'bg-successbg text-success border border-success/20',
    amber: 'bg-warningbg text-warning border border-warning/20',
    red: 'bg-dangerbg text-danger border border-danger/20',
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${tones[tone]}`}>{children}</span>;
}

export function EligibilityBadge({ status }: { status: Eligibility }) {
  const map: Record<Eligibility, { label: string; tone: 'green' | 'amber' | 'sky' | 'red' }> = {
    eligible: { label: 'Memenuhi Syarat', tone: 'green' },
    near_eligible: { label: 'Hampir Cocok', tone: 'amber' },
    incomplete_profile: { label: 'Lengkapi Nilai', tone: 'sky' },
    ineligible: { label: 'Belum Memenuhi', tone: 'red' },
  };
  return <Badge tone={map[status].tone}>{map[status].label}</Badge>;
}

export function StatusBadge({ status }: { status: string }) {
  const tone = ['accepted', 'done', 'approved', 'verified', 'valid', 'clean'].includes(status)
    ? 'green'
    : ['needs_revision', 'rejected', 'infected', 'suspended'].includes(status)
    ? 'red'
    : ['interview', 'near_eligible', 'pending', 'in_review', 'draft'].includes(status)
    ? 'amber'
    : 'blue';
  const labels: Record<string, string> = {
    draft: 'Draf', submitted: 'Terkirim', in_review: 'Sedang Ditinjau', needs_revision: 'Perlu Revisi',
    interview: 'Wawancara', accepted: 'Diterima', rejected: 'Tidak Diterima', withdrawn: 'Ditarik',
    expired: 'Kedaluwarsa', external_marked_submitted: 'Daftar Eksternal', todo: 'Belum Selesai',
    done: 'Selesai', pending: 'Menunggu', approved: 'Disetujui', verified: 'Terverifikasi',
    suspended: 'Ditangguhkan', valid: 'Valid', clean: 'Aman',
  };
  return <Badge tone={tone}>{labels[status] ?? status.replace(/_/g, ' ')}</Badge>;
}

export function PageHeader({ title, subtitle, back }: { title: string; subtitle?: string; back?: string }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      {back && (
        <Link href={back} className="btn-base btn-outline mt-0.5 !min-h-[38px] !px-2.5 text-ink" aria-label="Kembali">
          <ChevronLeft size={18} />
        </Link>
      )}
      <div>
        <h1 className="t-h1 text-ink">{title}</h1>
        {subtitle && <p className="t-sm text-txtsecondary mt-0.5">{subtitle}</p>}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, desc, action }: { icon?: React.ReactNode; title: string; desc?: string; action?: React.ReactNode }) {
  return (
    <div className="sb-card flex flex-col items-center py-10 text-center">
      <div className="mb-3 rounded-2xl bg-brandsoft p-3 text-brand">{icon ?? <Sparkles size={22} />}</div>
      <p className="t-h3 text-ink">{title}</p>
      {desc && <p className="muted mt-1 max-w-sm">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const desktopNav = [
  { href: '/dashboard', label: 'Beranda' },
  { href: '/katalog', label: 'Jelajah' },
  { href: '/misi', label: 'Misi' },
  { href: '/timeline', label: 'Jadwal' },
  { href: '/profil', label: 'Profil' },
];

const moreLinks = [
  { href: '/rekomendasi', label: 'Rekomendasi Skor (F04)', icon: Sparkles },
  { href: '/brankas', label: 'Brankas Dokumen (F03)', icon: FolderLock },
  { href: '/pendaftaran', label: 'Pendaftaran & Status (F07)', icon: ClipboardCheck },
  { href: '/notifikasi', label: 'Notifikasi & Pengingat (F06)', icon: Bell },
  { href: '/chat', label: 'Asisten Beasiswa (F09)', icon: Bot },
];

const mobileNav = [
  { href: '/dashboard', label: 'Beranda', icon: Home, keys: ['/dashboard'] },
  { href: '/katalog', label: 'Jelajah', icon: BookOpen, keys: ['/katalog'] },
  { href: '/misi', label: 'Misi', icon: Target, keys: ['/misi'] },
  { href: '/timeline', label: 'Jadwal', icon: CalendarDays, keys: ['/timeline'] },
  { href: '/profil', label: 'Profil', icon: UserRound, keys: ['/profil'] },
];

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, db, logout } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [themeTrack, setThemeTrack] = useState<'sma' | 'smp'>('sma');

  const profile = currentUser ? db.profiles.find((p) => p.user_id === currentUser.id) : undefined;
  const unread = currentUser ? db.notifications.filter((n) => n.user_id === currentUser.id && !n.read_at).length : 0;
  const isPublic = pathname === '/' || pathname === '/masuk' || pathname.startsWith('/izin-wali');

  useEffect(() => {
    if (profile?.track) setThemeTrack(profile.track === 'smp' ? 'smp' : 'sma');
  }, [profile?.track]);

  useEffect(() => {
    document.documentElement.setAttribute('data-track', themeTrack);
  }, [themeTrack]);

  useEffect(() => {
    document.body.classList.remove('stagger-ready');
    const id = requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('stagger-ready')));
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  const isSmp = themeTrack === 'smp';

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      {currentUser?.role === 'admin' && !isPublic && (
        <div className="bg-adminbg py-1 text-center text-[11px] font-semibold text-white">
          <ShieldCheck size={12} className="mr-1 inline" /> Sesi Admin Dilindungi MFA (simulasi) · Semua aksi tercatat di audit_logs
        </div>
      )}

      {!isPublic && currentUser && (
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
          <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-5">
              <Link href={currentUser.role === 'student' ? '/dashboard' : currentUser.role === 'provider' ? '/penyedia' : '/admin'} className="flex items-center gap-2.5">
                <LogoSVG size={34} />
                <span className="font-display hidden text-lg font-bold text-ink sm:block">Scholar Bridge</span>
                {currentUser.role !== 'student' && (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${currentUser.role === 'provider' ? 'bg-successbg text-success' : 'bg-adminbg text-accent'}`}>
                    {currentUser.role === 'provider' ? 'Penyedia' : 'Admin'}
                  </span>
                )}
              </Link>
              {currentUser.role === 'student' && (
                <nav className="hidden items-center gap-1 md:flex">
                  {desktopNav.map((item) => {
                    const active = pathname === item.href || (item.href === '/katalog' && pathname.startsWith('/katalog/'));
                    return (
                      <Link key={item.href} href={item.href}
                        className={`rounded-xl px-3.5 py-2 text-sm font-bold transition-colors ${active ? 'bg-brandsoft text-brand' : 'text-txtsecondary hover:bg-sunken hover:text-ink'}`}>
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              )}
              {currentUser.role === 'provider' && (
                <nav className="hidden items-center gap-1 sm:flex">
                  <Link href="/penyedia" className={`rounded-xl px-3.5 py-2 text-sm font-bold ${pathname === '/penyedia' ? 'bg-brandsoft text-brand' : 'text-txtsecondary'}`}>Dasbor</Link>
                  <Link href="/katalog" className="rounded-xl px-3.5 py-2 text-sm font-bold text-txtsecondary hover:bg-sunken">Katalog</Link>
                </nav>
              )}
            </div>

            <div className="flex items-center gap-2">
              {currentUser.role === 'student' && (
                <div className="hidden rounded-xl border border-line bg-sunken p-1 text-[11px] font-bold sm:flex" title="Tema warna jenjang (data akun tetap milikmu)">
                  <button type="button" onClick={() => setThemeTrack('sma')} className={`rounded-lg px-2.5 py-1 ${!isSmp ? 'bg-white text-brand shadow-sm' : 'text-txtmuted'}`}>SMA</button>
                  <button type="button" onClick={() => setThemeTrack('smp')} className={`rounded-lg px-2.5 py-1 ${isSmp ? 'bg-white text-success shadow-sm' : 'text-txtmuted'}`}>SMP</button>
                </div>
              )}
              {currentUser.role === 'student' && (
                <button type="button" onClick={() => { setMoreOpen((v) => !v); setMenuOpen(false); }} className="btn-base btn-outline !min-h-[40px] !px-2.5 text-xs" aria-label="Menu lainnya">
                  <Menu size={16} /> <span className="hidden sm:inline">Lainnya</span>
                </button>
              )}
              <Link href="/notifikasi" className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-surface hover:bg-sunken" aria-label="Notifikasi">
                <Bell size={18} />
                {unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-danger" />}
              </Link>
              <button type="button" onClick={() => { setMenuOpen((v) => !v); setMoreOpen(false); }} className="flex items-center gap-2 rounded-xl border border-line bg-surface px-2 py-1.5 text-xs font-bold text-ink hover:bg-sunken">
                <span className="hidden max-w-28 truncate sm:inline">{currentUser.full_name}</span>
                <Avatar cfg={profile?.avatar_config_json} size={26} className="!rounded-lg" />
              </button>
            </div>
          </div>

          {moreOpen && currentUser.role === 'student' && (
            <div className="border-t border-line bg-surface px-4 py-3">
              <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {moreLinks.map((item) => (
                  <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)}
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${pathname === item.href ? 'bg-brandsoft text-brand' : 'text-txtsecondary hover:bg-sunken hover:text-ink'}`}>
                    <item.icon size={16} /> {item.label}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {menuOpen && (
            <div className="border-t border-line bg-surface px-4 py-3">
              <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-txtsecondary">{currentUser.email} · {currentUser.role === 'admin' && <span className="font-bold text-success">MFA aktif ✓</span>}</div>
                <div className="flex gap-2">
                  {currentUser.role === 'student' && <Link href="/profil" onClick={() => setMenuOpen(false)} className="btn-base btn-outline !min-h-[36px] px-3 text-xs">Profil Saya</Link>}
                  <button type="button" onClick={() => { logout(); setMenuOpen(false); router.push('/masuk'); }} className="btn-base btn-outline !min-h-[36px] px-3 text-xs text-danger">
                    <LogOut size={14} /> Keluar
                  </button>
                </div>
              </div>
            </div>
          )}
        </header>
      )}

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-5 pb-28 sm:px-6 md:pb-12">
        {children}
      </main>

      {!isPublic && currentUser?.role === 'student' && (
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-line bg-surface/95 px-1 pt-1.5 backdrop-blur-sm md:hidden" style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))', minHeight: 68 }}>
          <div className="grid grid-cols-5">
            {mobileNav.map((item) => {
              const active = pathname === item.href || (item.href === '/katalog' && pathname.startsWith('/katalog/'));
              return (
                <Link key={item.href} href={item.href}
                  className={`flex min-h-[50px] flex-col items-center justify-center gap-0.5 transition-transform active:scale-90 ${active ? 'text-brand' : 'text-txtmuted'}`}>
                  <span className={`rounded-full px-3 py-1 ${active ? 'bg-brandsoft' : ''}`} style={active && isSmp ? { background: 'var(--track-soft)', color: 'var(--track-accent)' } : undefined}>
                    <item.icon size={20} strokeWidth={1.9} />
                  </span>
                  <span className="text-[11px] font-bold">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {!isPublic && currentUser && currentUser.role !== 'student' && (
        <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t-2 border-line bg-surface/95 px-2 py-2 text-xs font-bold backdrop-blur-sm md:hidden">
          <Link href={currentUser.role === 'provider' ? '/penyedia' : '/admin'} className="flex items-center gap-1.5 text-brand"><LayoutDashboard size={16} /> Panel</Link>
          <Link href="/katalog" className="flex items-center gap-1.5 text-txtsecondary"><BookOpen size={16} /> Katalog</Link>
          <button type="button" onClick={() => { logout(); router.push('/masuk'); }} className="flex items-center gap-1.5 text-danger"><LogOut size={16} /> Keluar</button>
        </nav>
      )}
    </div>
  );
}
