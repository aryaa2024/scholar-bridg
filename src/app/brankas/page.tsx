'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileText, FolderLock, ScanLine, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { Badge, EmptyState, PageHeader, StatusBadge } from '@/components/ui';
import { BizError, useStore } from '@/lib/store';

const CATEGORIES = ['rapor', 'rekomendasi', 'prestasi', 'kk', 'kartu_bantuan', 'portofolio', 'lainnya'];

export default function VaultPage() {
  const { currentUser, db, uploadDocument, confirmOcr, deleteDocument } = useStore();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState('rapor');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ocrDraft, setOcrDraft] = useState<{ docId: string; avg_score: string; school_name: string; semester: string } | null>(null);

  useEffect(() => { if (!currentUser) router.replace('/masuk'); }, [currentUser, router]);
  if (!currentUser) return null;

  const docs = db.documents.filter((d) => d.owner_user_id === currentUser.id && !d.deleted_at);
  const remaining = 20 - docs.length;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const created = await uploadDocument(file, category);
      if (created.ocr_status === 'draft') {
        setOcrDraft({
          docId: created.id,
          avg_score: String(created.ocr_extracted_json.avg_score ?? ''),
          school_name: created.ocr_extracted_json.school_name ?? '',
          semester: created.ocr_extracted_json.semester ?? '',
        });
      }
    } catch (e) {
      setError(e instanceof BizError ? e.message : 'Gagal mengunggah berkas.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Brankas Dokumen (F03)" subtitle="Unggah sekali, pakai ulang di banyak lamaran · maks. 5 MB/file, 20 berkas aktif" />

      <div className="card !p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><FolderLock size={19} className="text-blue-700" /><p className="font-bold">Unggah Berkas Baru</p></div>
          <Badge tone={remaining > 0 ? 'green' : 'red'}>Sisa kuota: {remaining} / 20</Badge>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <div>
            <label className="label">Kategori Dokumen</label>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c.replace('_', ' ').toUpperCase()}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Berkas (PDF / JPG / PNG)</label>
            <input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => onFile(e.target.files?.[0])}
              className="input file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1 file:text-xs file:font-bold file:text-blue-700" />
          </div>
          <div className="flex items-end">
            <button onClick={() => fileRef.current?.click()} disabled={busy} className="btn-primary w-full !py-2.5 text-xs">
              <Upload size={15} /> {busy ? 'Memeriksa...' : 'Pilih Berkas'}
            </button>
          </div>
        </div>
        {error && <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div>}
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-slate-500"><ShieldCheck size={13} /> Validasi magic bytes · simulasi antivirus & strip EXIF · salinan snapshot dibuat saat kirim lamaran</p>
      </div>

      {ocrDraft && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
          <p className="flex items-center gap-2 text-sm font-extrabold text-amber-900"><ScanLine size={18} /> Periksa dulu sebelum disimpan (OCR Rapor — simulasi input manual)</p>
          <p className="mt-1 text-xs text-amber-800">Hasil OCR tidak pernah otomatis menimpa profil. Koreksi nilai bila perlu lalu tekan Konfirmasi.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div><label className="label">Rata-rata Nilai (0–100)</label><input type="number" min={0} max={100} step="0.1" className="input" value={ocrDraft.avg_score} onChange={(e) => setOcrDraft({ ...ocrDraft, avg_score: e.target.value })} /></div>
            <div><label className="label">Nama Sekolah</label><input className="input" value={ocrDraft.school_name} onChange={(e) => setOcrDraft({ ...ocrDraft, school_name: e.target.value })} /></div>
            <div><label className="label">Semester</label><input className="input" value={ocrDraft.semester} onChange={(e) => setOcrDraft({ ...ocrDraft, semester: e.target.value })} /></div>
          </div>
          <div className="mt-3 flex gap-2">
            <button className="btn-primary !py-2 text-xs" onClick={() => {
              confirmOcr(ocrDraft.docId, {
                avg_score: ocrDraft.avg_score ? Number(ocrDraft.avg_score) : undefined,
                school_name: ocrDraft.school_name || undefined,
                semester: ocrDraft.semester || undefined,
              });
              setOcrDraft(null);
            }}><CheckCircle2 size={14} /> Konfirmasi & Simpan ke Profil</button>
            <button className="btn-ghost !py-2 text-xs" onClick={() => setOcrDraft(null)}>Batal</button>
          </div>
        </div>
      )}

      {docs.length === 0 ? (
        <EmptyState icon={<FolderLock size={22} />} title="Brankas masih kosong" desc="Unggah rapor atau sertifikat sekali, lalu tautkan di misi persyaratan." />
      ) : (
        <div className="space-y-3">
          {docs.map((d) => (
            <div key={d.id} className="card flex items-start gap-3">
              <div className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><FileText size={20} /></div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{d.file_name}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Badge tone="sky">{d.doc_category.replace('_', ' ')}</Badge>
                  <Badge tone="green"><ShieldCheck size={11} className="mr-1" /> {d.scan_status}</Badge>
                  <StatusBadge status={d.ocr_status} />
                  <span className="text-[11px] text-slate-400">{(d.file_size_bytes / 1024).toFixed(0)} KB · {new Date(d.created_at).toLocaleDateString('id-ID')}</span>
                </div>
                {d.ocr_status === 'confirmed' && d.doc_category === 'rapor' && (
                  <p className="mt-2 text-xs text-slate-600">Nilai rapor terkonfirmasi: <strong>{d.ocr_extracted_json.avg_score ?? '-'}</strong> · {d.ocr_extracted_json.school_name ?? '-'}</p>
                )}
                {d.ocr_status === 'draft' && (
                  <button className="mt-2 text-xs font-bold text-amber-700 underline" onClick={() => setOcrDraft({
                    docId: d.id, avg_score: String(d.ocr_extracted_json.avg_score ?? ''),
                    school_name: d.ocr_extracted_json.school_name ?? '', semester: d.ocr_extracted_json.semester ?? '',
                  })}>Periksa draf OCR sekarang</button>
                )}
              </div>
              <button onClick={() => deleteDocument(d.id)} className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Hapus dari brankas (snapshot lamaran tetap aman)">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
