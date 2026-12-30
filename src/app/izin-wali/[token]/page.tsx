'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { Badge, PageHeader, StatusBadge } from '@/components/ui';
import { useStore } from '@/lib/store';

export default function GuardianConsentPage() {
  const params = useParams<{ token: string }>();
  const { db, decideGuardianConsent } = useStore();
  const [message, setMessage] = useState('');
  const [ok, setOk] = useState(false);
  const consent = db.consents.find((c) => c.token === params.token);

  const decide = (d: 'approved' | 'rejected') => {
    const res = decideGuardianConsent(params.token, d);
    setOk(res.ok);
    setMessage(res.ok
      ? (d === 'approved' ? 'Terima kasih! Persetujuan data telah tercatat. Siswa kini dapat mengirim pendaftaran internal.' : 'Penolakan telah tercatat dan siswa mendapat notifikasi.')
      : `Tidak dapat memproses: ${res.reason ?? 'tautan tidak valid'}`);
  };

  return (
    <div className="mx-auto max-w-lg py-6">
      <div className="mb-5 flex items-center gap-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white"><ShieldCheck size={20} /></div>
        <div><p className="text-xs font-bold uppercase tracking-wide text-emerald-700">Persetujuan Orang Tua / Wali</p><p className="text-lg font-extrabold text-slate-900">Scholar Bridge · F14</p></div>
      </div>

      <div className="card !p-6">
        <PageHeader title="Izin Pemrosesan Data Siswa" subtitle="Tautan sekali pakai · kedaluwarsa 7 hari (simulasi email wali)" />
        {!consent ? (
          <div className="rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-700">Tautan tidak ditemukan atau tidak valid.</div>
        ) : (
          <>
            <div className="space-y-2 rounded-2xl bg-slate-50 p-4 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Nama Siswa</span><strong>{db.users.find((u) => u.id === consent.student_user_id)?.full_name ?? '-'}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Wali</span><strong>{consent.guardian_name}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Email Wali</span><strong className="break-all">{consent.guardian_email}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Jenis Izin</span><Badge>{consent.consent_type === 'data_usage' ? 'Pemrosesan Data' : 'Pembayaran'}</Badge></div>
              <div className="flex justify-between"><span className="text-slate-500">Status</span><StatusBadge status={consent.status} /></div>
              <div className="flex justify-between"><span className="text-slate-500">Kedaluwarsa</span><span>{new Date(consent.expires_at).toLocaleDateString('id-ID')}</span></div>
            </div>

            <p className="muted mt-4 leading-relaxed">
              Dengan menyetujui, Anda mengizinkan Scholar Bridge memproses data profil dan berkas siswa untuk keperluan rekomendasi serta pendaftaran beasiswa. Data tidak dijual atau digunakan untuk iklan sesuai UU No. 27/2022 tentang Pelindungan Data Pribadi.
            </p>

            {message && <div className={`mt-4 rounded-xl p-3 text-sm font-bold ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>{message}</div>}

            {consent.status === 'pending' && (
              <div className="mt-5 grid grid-cols-2 gap-3">
                <button onClick={() => decide('rejected')} className="btn-ghost !py-3 text-rose-600"><XCircle size={16} /> Tolak</button>
                <button onClick={() => decide('approved')} className="btn !bg-emerald-600 !py-3 text-white hover:!bg-emerald-700"><CheckCircle2 size={16} /> Setujui</button>
              </div>
            )}
          </>
        )}
        <div className="mt-5 text-center"><Link href="/masuk" className="text-xs font-bold text-blue-700 underline">Kembali ke Scholar Bridge</Link></div>
      </div>
    </div>
  );
}
