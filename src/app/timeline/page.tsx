'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, CalendarDays, Check, Plus, Trash2 } from 'lucide-react';
import { Badge, PageHeader } from '@/components/ui';
import { useStore } from '@/lib/store';

export default function TimelinePage() {
  const { currentUser, db, addTarget, toggleTarget, deleteTarget, markNotificationRead } = useStore();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');

  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser) return null;

  const myApps = db.applications.filter((a) => a.student_user_id === currentUser.id);
  const events = myApps
    .map((a) => ({ app: a, sch: db.scholarships.find((s) => s.id === a.scholarship_id) }))
    .filter((e) => e.sch)
    .flatMap((e) => [
      ...e.sch!.timeline_json.map((t) => ({ ...t, scholarship: e.sch!.title, source: 'Program' })),
      { label: 'Tenggat Pendaftaran', date: e.sch!.deadline_at.slice(0, 10), scholarship: e.sch!.title, source: 'Penting' },
    ])
    .sort((a, b) => a.date.localeCompare(b.date));
  const targets = db.targets.filter((t) => t.user_id === currentUser.id).sort((a, b) => a.target_date.localeCompare(b.target_date));
  const notifs = db.notifications.filter((n) => n.user_id === currentUser.id);

  return (
    <div className="space-y-5">
      <PageHeader title="Timeline & Pengingat (F06)" subtitle="Gabungan tenggat program yang diikuti, target pribadi, dan pengingat in-app" />

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="section-title flex items-center gap-2"><CalendarDays size={18} className="text-blue-700" /> Jadwal Program</h2>
          {events.length === 0 ? (
            <p className="muted mt-3">Belum ada jadwal. Mulai misi dari salah satu beasiswa di Katalog.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {events.map((e, i) => (
                <li key={i} className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
                  <div className="rounded-lg bg-blue-100 px-2 py-1 text-center text-[11px] font-extrabold text-blue-800">
                    {new Date(e.date + 'T00:00:00').toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold text-slate-800">{e.label}</p>
                    <p className="text-xs text-slate-500">{e.scholarship}</p>
                  </div>
                  <Badge tone={e.source === 'Penting' ? 'amber' : 'blue'}>{e.source}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 className="section-title flex items-center gap-2"><Check size={18} className="text-emerald-700" /> Target Pribadi</h2>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input className="input flex-1" placeholder="Contoh: minta tanda tangan kepsek" value={title} onChange={(e) => setTitle(e.target.value)} />
            <input type="date" className="input sm:!w-40" value={date} onChange={(e) => setDate(e.target.value)} />
            <button className="btn-primary !py-2 text-xs" onClick={() => { if (title && date) { addTarget(title, date); setTitle(''); setDate(''); } }}><Plus size={14} /> Tambah</button>
          </div>
          <ul className="mt-3 space-y-2">
            {targets.length === 0 && <li className="muted">Belum ada target pribadi.</li>}
            {targets.map((t) => (
              <li key={t.id} className="flex items-center gap-2 rounded-xl border border-slate-100 p-2.5">
                <input type="checkbox" checked={t.done} onChange={() => toggleTarget(t.id)} />
                <div className="flex-1">
                  <p className={`text-sm font-semibold ${t.done ? 'text-slate-400 line-through' : 'text-slate-800'}`}>{t.title}</p>
                  <p className="text-[11px] text-slate-500">{t.target_date}</p>
                </div>
                <button onClick={() => deleteTarget(t.id)} className="text-slate-400 hover:text-rose-600"><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card">
        <h2 className="section-title flex items-center gap-2"><Bell size={18} className="text-amber-600" /> Pengingat In-App (H-7 / H-3 / H-1 & Status)</h2>
        <ul className="mt-3 space-y-2">
          {notifs.length === 0 && <li className="muted">Belum ada pengingat.</li>}
          {notifs.map((n) => (
            <li key={n.id} className={`rounded-xl border p-3 ${n.read_at ? 'border-slate-100 bg-white' : 'border-blue-100 bg-blue-50/50'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">{n.title}</p>
                <span className="text-[11px] text-slate-500">{new Date(n.scheduled_for).toLocaleDateString('id-ID')}</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">{n.body}</p>
              <div className="mt-2 flex gap-3 text-xs font-bold">
                <Link href={n.link} className="text-blue-700">Buka →</Link>
                {!n.read_at && <button onClick={() => markNotificationRead(n.id)} className="text-slate-500 underline">Tandai dibaca</button>}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
