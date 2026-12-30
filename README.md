# Scholar Bridge — Aplikasi Pendaftaran Beasiswa Siswa SMP & SMA/SMK Jakarta

Proyek UAS · Next.js 14 (App Router) + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Auth, Storage) · Bahasa Indonesia · Mobile-first.

> **Mode Demo Lokal (default):** aplikasi langsung bisa dijalankan tanpa akun Supabase. Seluruh data demo (5 program, akun siswa/penyedia/admin, dokumen, misi, izin wali) tersimpan di `localStorage` browser dan bisa di-reset dari halaman **Profil → Reset data demo**.
>
> **Mode Supabase (opsional, untuk produksi/UAS dengan database):** jalankan migrasi SQL di folder `supabase/migrations/`, buat akun demo, lalu isi `.env.local`. API `/api/v1` dan RLS PostgreSQL aktif penuh.

---

## 1. Struktur Folder

```text
scholar-bridge/
├── src/
│   ├── app/
│   │   ├── layout.tsx                     # Root layout + StoreProvider + AppChrome
│   │   ├── globals.css                    # Tailwind + tema SMP #38BDF8/#F0F9FF, SMA #1D4ED8/#EFF6FF
│   │   ├── page.tsx                       # Landing page
│   │   ├── masuk/page.tsx                 # Login, daftar siswa, tombol akun demo sekali klik
│   │   ├── dashboard/page.tsx             # Beranda siswa (profil, ringkasan, rekomendasi)
│   │   ├── katalog/page.tsx               # F02: cari & saring 5 program
│   │   ├── katalog/[id]/page.tsx          # F02: detail syarat, fasilitas, timeline, skor F04
│   │   ├── rekomendasi/page.tsx           # F04: skor, alasan, breakdown, tie-breaker
│   │   ├── brankas/page.tsx               # F03: unggah, magic bytes, OCR manual, kuota 20
│   │   ├── misi/page.tsx                  # F05: misi dari syarat, taut dokumen, esai, status
│   │   ├── timeline/page.tsx              # F06: jadwal, target pribadi, pengingat H-7/H-3/H-1
│   │   ├── pendaftaran/page.tsx           # F07: submit internal (snapshot) / tandai eksternal
│   │   ├── profil/page.tsx                # F01 + F11a avatar + F14 izin wali (tautan tampil di layar)
│   │   ├── notifikasi/page.tsx            # F06: daftar notifikasi & tandai dibaca
│   │   ├── chat/page.tsx                  # F09: chatbot berbasis data program + sitasi + kuota 10/hari
│   │   ├── izin-wali/[token]/page.tsx     # F14: halaman persetujuan wali (simulasi email)
│   │   ├── penyedia/page.tsx              # F08: program, syarat, pendaftar non-draf, review snapshot
│   │   ├── admin/page.tsx                 # F15: verifikasi, suspensi, moderasi, audit log + MFA
│   │   └── api/v1/[[...path]]/route.ts    # Kontrak REST /api/v1 untuk mode Supabase
│   ├── components/ui.tsx                  # Avatar SVG, Badge, StatusBadge, Header, BottomNav
│   └── lib/
│       ├── types.ts                       # Semua tipe data DB
│       ├── matching.ts                    # F04: hard filter + rumus deterministik + tie-breaker
│       ├── matching.test.ts               # Unit test wajib: Nadia Putri = 88%
│       ├── seed.ts                        # 5 program + akun demo + data contoh
│       ├── store.tsx                      # Business rules (RBAC, F14, snapshot, OCR, kuota AI)
│       └── supabase.ts                    # Klien browser/server/admin Supabase
├── supabase/
│   ├── migrations/
│   │   ├── 001_schema.sql                 # Enum, 20 tabel, constraint, index, trigger profil
│   │   ├── 002_rls.sql                    # RLS + RPC decide_guardian_consent (SHA-256)
│   │   ├── 003_storage.sql                # 3 bucket privat + storage RLS
│   │   └── 004_functions_and_seed.sql     # Fungsi F04 SQL, trigger syarat baru, 5 program
│   └── seed_demo_users.sql                # Isi peran & profil akun demo Supabase Auth
├── vitest.config.ts
└── README.md
```

---

## 2. Instalasi (Pemula, Windows/Mac/Linux)

1. Install **Node.js LTS** (https://nodejs.org, pilih LTS ≥ 18; disarankan 20/22).
2. Buka terminal/CMD di folder `scholar-bridge`:
   ```bash
   npm install
   ```
3. Jalankan:
   ```bash
   npm run dev
   ```
4. Buka browser: **http://localhost:3000**
5. Uji unit test rumus F04:
   ```bash
   npm test
   ```
   Harus muncul `8 passed`, termasuk **Nadia Putri × Beasiswa Cakrawala = 88%**.

> Jika port 3000 dipakai aplikasi lain: `npm run dev -- -p 3001`.

---

## 3. Setup Supabase (Opsional, untuk mode database nyata)

1. Buat akun gratis di **https://supabase.com** → **New Project** → isi nama `scholar-bridge`, password database, pilih region **Singapore**. Tunggu ~2 menit.
2. Menu **Project Settings → API**, salin:
   - `Project URL`
   - `anon public` key
   - `service_role` key (**rahasia, jangan pernah dipublish ke frontend**)
3. Buat file `scholar-bridge/.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJhbGci...
   SUPABASE_SERVICE_ROLE_KEY=eyJhbGci...
   ```
4. Menu **SQL Editor → New query**, jalankan **berurutan**:
   1. `supabase/migrations/001_schema.sql`
   2. `supabase/migrations/002_rls.sql`
   3. `supabase/migrations/003_storage.sql`
   4. `supabase/migrations/004_functions_and_seed.sql`
5. Buat akun demo di **Authentication → Users → Add user** (centang *Auto Confirm User*):
   | Email | Password | Peran |
   | --- | --- | --- |
   | `siswa@demo.scholarbridge.id` | `Demo1234!` | siswa < 18 thn |
   | `nadia@demo.scholarbridge.id` | `Demo1234!` | siswa 18 thn |
   | `penyedia@demo.scholarbridge.id` | `Demo1234!` | penyedia |
   | `admin@demo.scholarbridge.id` | `Demo1234!` | admin (MFA) |
6. Jalankan `supabase/seed_demo_users.sql` di SQL Editor, lalu jalankan ulang `004_functions_and_seed.sql` agar 5 program & syaratnya terisi.
7. **Authentication → URL Configuration**: tambahkan `http://localhost:3000/**` ke *Redirect URLs*.
8. Restart `npm run dev`. Endpoint API dapat diuji dengan Bearer token Supabase:
   `GET http://localhost:3000/api/v1/health` → `{"data":{"status":"ok",...}}`
   `GET http://localhost:3000/api/v1/scholarships` → 5 program published.

> **Catatan:** UI pada versi ini memakai store demo lokal agar langsung jalan untuk UAS tanpa konfigurasi. Migrasi SQL + `/api/v1` sudah lengkap dan siap dipakai untuk integrasi penuh / tugas backend. Untuk menghubungkan UI ke Supabase Auth, ganti fungsi `login`/`register` di `src/lib/store.tsx` dengan `createSupabaseBrowser().auth.signInWithPassword(...)` dan panggil endpoint `/api/v1` sesuai kontrak PRD.

---

## 4. Cara Menjalankan & Deploy

### Lokal
```bash
npm install
npm test          # unit test F04
npm run typecheck # cek TypeScript
npm run build     # build produksi
npm run start     # jalankan hasil build (localhost:3000)
```

### Deploy ke Vercel (paling mudah)
1. Upload folder `scholar-bridge` ke GitHub (atau import langsung via Vercel CLI).
2. Buka **https://vercel.com → Add New → Project** → pilih repo → Framework **Next.js**.
3. Jika memakai Supabase: isi *Environment Variables* `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
4. Klik **Deploy**. Setelah selesai, tambahkan URL Vercel (`https://nama-proyek.vercel.app/**`) ke *Redirect URLs* Supabase.
5. Update `official_url` di `004_functions_and_seed.sql` bila memakai domain nyata.

---

## 5. Panduan Mengetes Setiap Fitur (Akun Demo)

Semua akun memakai password **`Demo1234!`**. Di halaman `/masuk` ada tombol sekali klik.

| Fitur | Akun | Langkah Uji | Hasil yang Diharapkan |
| --- | --- | --- | --- |
| **F01 Profil & F11a Avatar** | Raka / Nadia | `/profil` → ubah jenjang, sekolah, nilai, minat, prestasi; pilih avatar | Persentase kelengkapan naik 20% per komponen; avatar berubah |
| **F02 Katalog & Detail** | Siapa pun | `/katalog` → cari "Cakrawala", filter SMA/Jakarta → buka detail | 5 program published tampil; detail memuat syarat, fasilitas, timeline, tautan resmi |
| **F03 Brankas** | Raka | `/brankas` → unggah PDF/PNG ≤ 5 MB kategori `rapor` | Muncul peringatan **"Periksa dulu sebelum disimpan"**, form input manual nilai/sekolah; konfirmasi mengisi profil. Unggah file `.txt` ditolak (magic bytes) |
| **F04 Rekomendasi** | Nadia | `/rekomendasi` | Nadia × Cakrawala = **88%** (35+20+12,5+10+10 = 87,5 dibulatkan). Raka nilai 84 (<85 selisih 1) → *near_eligible*, akademik 15 |
| **F05 Misi** | Raka | `/misi` → tautkan `Rapor_SMAN8...` ke misi rapor, tulis esai, ubah status | Status `todo → in_review → done`, skor F04 ikut naik otomatis |
| **F06 Timeline & Pengingat** | Raka | `/timeline` → tambah target pribadi; centang; tandai notifikasi dibaca | Jadwal program + target + notifikasi H-7/H-3/H-1 muncul |
| **F07 Pendaftaran** | **Raka (<18)** | `/pendaftaran` → klik "Kirim Lamaran Internal" | **Diblokir** dengan pesan izin wali wajib. Setelah wali setuju & syarat selesai → terkirim + **snapshot** dibuat |
| **F07 Pendaftaran** | **Nadia (18)** | `/pendaftaran` → Kirim Lamaran Internal pada program draft-nya | Langsung terkirim, daftar snapshot immutable tampil. Coba hapus berkas di Brankas → snapshot di pendaftaran tetap utuh |
| **F07 Jalur Eksternal** | Raka | `/pendaftaran` → mulai misi KJP → tandai "Sudah Daftar" | Status `Daftar Eksternal Ditandai`, pengingat tetap aktif |
| **F08 Dasbor Penyedia** | Penyedia | `/penyedia` → tab Pendaftar | **Hanya melihat lamaran Nadia (in_review), TIDAK melihat draf Raka**. Ubah status ke `needs_revision` tanpa catatan → ditolak; dengan catatan → notifikasi siswa muncul. Tab Program: tambah syarat → draf siswa tetap ada + misi baru + notifikasi |
| **F09 Chatbot** | Raka | `/chat` → tanya "Apa syarat Beasiswa Cakrawala?" / "Kapan tenggat?" / "bagaimana cuaca?" | Jawaban dari data program + **Sumber Data Program** tertaut; di luar konteks diarahkan ke situs resmi; kuota 10 pesan/hari |
| **F14 Izin Wali** | Raka | `/profil` → salin tautan simulasi email → buka `/izin-wali/<token>` → **Setujui** | Status berubah `approved`, notifikasi siswa muncul, Raka kini bisa kirim lamaran. Coba email sama dengan siswa → ditolak; klik tautan yang sudah dipakai → ditolak |
| **F15 Panel Admin** | Admin | `/admin` → Verifikasi / Moderasi / Audit Log | MFA aktif (simulasi), verifikasi penyedia, tangguhkan program, semua aksi tercatat di audit log append-only |
| **RBAC / IDOR** | Semua | Coba buka `/penyedia` sebagai siswa atau `/admin` sebagai penyedia | Dialihkan ke `/masuk`; penyedia tidak melihat draf; siswa hanya melihat data sendiri |

### Simulasi yang disengaja (sesuai permintaan UAS)
- **Email wali:** tautan sekali pakai ditampilkan di layar (`/profil`), bukan dikirim lewat SMTP.
- **OCR:** hasil draf tampil dengan label *"Periksa dulu sebelum disimpan"* + input manual; tidak menimpa profil sebelum konfirmasi.
- **Antivirus & MFA:** status `clean` dan banner MFA admin disimulasikan (validasi magic bytes asli tetap aktif).
- **Tidak dikerjakan:** pembayaran, chat penyedia (F10), WhatsApp (F12), Asisten Berkas AI (F13), ekspor/hapus data (F16).

---

## 6. Alur Aplikasi untuk Presentasi ke Dosen (≈ 3 menit)

1. **Masuk sebagai Raka (siswa 16 tahun)** → tunjukkan tema biru SMA & kelengkapan profil 100% + avatar dasar (F01/F11a).
2. **Katalog (F02)** → 5 beasiswa Jakarta, filter jenjang/lokasi, buka detail Beasiswa Cakrawala.
3. **Brankas (F03)** → unggah rapor, tunjukkan validasi format + konfirmasi OCR manual sebelum nilai masuk profil.
4. **Rekomendasi (F04)** → tunjukkan rumus 35+20+25+20 & unit test **Nadia = 88%** (`npm test`); Raka dengan nilai 84 dapat status *near_eligible*.
5. **Misi (F05)** → syarat jadi misi terpantau; tautkan berkas dari brankas (unggah sekali, pakai ulang).
6. **Izin Wali (F14)** → coba kirim lamaran: **blokir**. Buka tautan simulasi email wali → Setujui → notifikasi muncul → kirim lamaran berhasil.
7. **Pendaftaran (F07)** → tunjukkan **snapshot berkas**; hapus berkas di brankas, buktikan snapshot tetap ada.
8. **Timeline & Chatbot (F06/F09)** → pengingat H-7/H-3/H-1, target pribadi, chatbot dengan sitasi & kuota.
9. **Pindah akun Penyedia (F08)** → lihat pendaftar non-draf (draf Raka tidak terlihat), tinjau snapshot, ubah status + catatan revisi.
10. **Pindah akun Admin (F15)** → MFA simulasi, verifikasi penyedia, moderasi, audit log append-only.
11. **Tutup** → sebutkan kepatuhan UU 27/2022, RLS PostgreSQL, snapshot immutable, dan batas demo UAS.

---

## 7. Unit Test F04 (Wajib)

```bash
npm test
```
`src/lib/matching.test.ts` memuat 8 test, termasuk:
> **Nadia Putri × Beasiswa Cakrawala**: 85 (35) + SMA/Jakarta (20) + 2/4 syarat selesai (12,5) + minat (10) + prestasi (10) = 87,5 → **88% (round half up)**.

Selain itu diuji: nilai kurang 3 poin (`near_eligible`, 15), kurang > 3 (`ineligible`, 0), nilai kosong (`incomplete_profile` + "Lengkapi Nilai"), tanpa syarat wajib (25), hard filter jenjang/usia, tie-breaker, dan kelengkapan profil 20%/komponen + batas usia 18 tahun.
