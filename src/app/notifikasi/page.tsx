'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Bell } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/ui';
import { useStore } from '@/lib/store';

export default function NotificationsPage() {
  const { currentUser, db, markNotificationRead } = useStore();
  const router = useRouter();
  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser) return null;
  const items = db.notifications.filter((n) => n.user_id === currentUser.id);

  return (
    <div className="space-y-5">
      <PageHeader title="Notifikasi" subtitle="Pengingat tenggat, izin wali, perubahan syarat, dan status seleksi" />
      {items.length === 0 ? <EmptyState icon={<Bell size={22} />} title="Belum ada notifikasi" /> : (
        <div className="space-y-3">
          {items.map((n) => (
            <div key={n.id} className={`card !p-4 ${n.read_at ? 'opacity-75' : 'border-blue-200 bg-blue-50/40'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-slate-900">{n.title}</p>
                <span className="text-[11px] text-slate-500">{new Date(n.scheduled_for).toLocaleString('id-ID')}</span>
              </div>
              <p className="muted mt-1">{n.body}</p>
              <div className="mt-3 flex gap-3 text-xs font-bold">
                <Link href={n.link} className="text-blue-700">Buka halaman →</Link>
                {!n.read_at && <button onClick={() => markNotificationRead(n.id)} className="text-slate-600 underline">Tandai dibaca</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
