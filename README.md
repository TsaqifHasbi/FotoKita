# FotoKita

Aplikasi web photobooth berbasis Next.js (App Router), TypeScript, Tailwind CSS, Zustand, dan pemrosesan Computer Vision lokal (`@mediapipe/tasks-vision`) untuk sesi foto Solo maupun kolaborasi Async LDR tanpa panggilan video.

## Fitur Utama

1. **Solo Photobooth Studio (`/studio`)**
   - Pemilih kamera WebRTC, mirror flip, timer 3/5/10 detik, mode Manual & Auto-Capture, suara shutter Web Audio API, dan Smart Retake per slot.
   - 9 preset filter warna real-time 60 FPS yang identik dengan hasil unduhan PNG 2x DPR (`object-cover` anti-gepeng).
   - Modul `fotoKitaBlur` (`HandLandmarker` lokal) untuk efek Gaussian Blur 51x51 saat gestur Peace terdeteksi atau mode Hands-Free Shutter 1,5 detik.

2. **Async LDR Draft Mode (`/ldr`)**
   - Pemotretan terpisah waktu: Orang A memilih layout dan tema background, memotret dengan penghapus background lokal (`SelfieSegmenter` + edge feathering), lalu membagikan link `/ldr/join/[share_token]`, PIN 4 digit opsional, dan QR Code.
   - Orang B memotret dengan panduan **Ghost Pose Guide** langsung di dalam viewfinder kamera, mengatur zoom, posisi X/Y, flip, dan urutan layer depan/belakang.
   - Penyimpanan potongan PNG transparan di bucket private `ldr-drafts` yang hanya diakses via Signed URL berdurasi pendek dan dibersihkan otomatis oleh cron harian `/api/cron/cleanup-drafts`.

3. **Autentikasi, RBAC, Admin Dashboard & Langganan Pro**
   - **Guest (tanpa login):** Solo Booth dan `fotoKitaBlur` dasar, hasil ekspor menyertakan watermark halus "FotoKita".
   - **Free (login Email / Google via Supabase Auth):** Buat & gabung LDR Draft tema standar, masa simpan 3 hari, watermark halus.
   - **Pro (Subscriber Mingguan / Bulanan):** Ekspor bersih tanpa watermark, pembukaan seluruh aset `is_premium = true` (tema LDR eksklusif, frame/stiker katalog Pro, mode Background Bokeh), upload custom frame PNG & custom background sendiri, masa simpan draft 7 hari, serta ekspor **Live Moment (WebM & GIF)**.
   - **Admin (`/admin`):** Dilindungi server-side via Next.js Proxy (`src/proxy.ts`), dilengkapi ringkasan metrik database, unggah & kelola aset `public-assets`, serta pencarian dan pengubahan role user (`free` / `pro` / `admin`).

## Menjalankan di Lokal

1. Salin variabel environment contoh:
   ```bash
   cp .env.example .env.local
   ```
   *(Catatan: Tanpa mengisi kunci Supabase atau Midtrans/Mayar, mode development lokal tetap berjalan penuh menggunakan penyimpanan lokal terisolasi `.local-ldr-storage/` serta tombol simulasi **Mock Payment Success** di `/pricing`.)*

2. Instal dependensi dan jalankan server pengembangan:
   ```bash
   npm install
   npm run dev
   ```

3. Buka `http://localhost:3000`.

## Persiapan Database Supabase

1. Buat project baru di Supabase Dashboard.
2. Buka **SQL Editor** dan jalankan kedua file migrasi secara berurutan:
   - `supabase/migrations/001_ldr_drafts.sql`
   - `supabase/migrations/002_auth_saas.sql`
3. Pada menu **Authentication -> Providers**, aktifkan **Email** dan **Google** (tambahkan callback URL `https://domain-anda.vercel.app/api/auth/callback`).
4. Salin `Project URL`, `anon / publishable key`, dan `service_role key` ke variabel environment.

## Panduan Ringkas Deploy GitHub ke Vercel

1. **Push kode ke GitHub**
   ```bash
   git init
   git add .
   git commit -m "Release FotoKita Tahap 1-3"
   git branch -M main
   git remote add origin https://github.com/username/fotokita.git
   git push -u origin main
   ```

2. **Impor Repository di Vercel**
   - Buka dashboard Vercel, klik **Add New -> Project**, lalu pilih repository `fotokita`.
   - Framework Preset akan otomatis terdeteksi sebagai **Next.js**.

3. **Isi Environment Variables di Vercel**
   Masukkan seluruh variabel dari `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_EMAILS`
   - `CRON_SECRET` dan `LDR_SIGNING_SECRET` (gunakan string acak minimal 32 karakter)
   - `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_IS_PRODUCTION` (atau `MAYAR_API_KEY` dan `MAYAR_WEBHOOK_SECRET`)

4. **Deploy & Sambungkan Webhook Pembayaran + Cron**
   - Klik **Deploy**. Vercel otomatis membaca `vercel.json` dan menjadwalkan cron harian `0 3 * * *` ke `/api/cron/cleanup-drafts` dengan header `Authorization: Bearer <CRON_SECRET>`.
   - Di dashboard Midtrans atau Mayar, arahkan Payment Notification / Webhook URL ke:
     `https://domain-anda.vercel.app/api/webhooks/payment`
