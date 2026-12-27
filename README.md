# FotoKita

Aplikasi web photobooth berbasis Next.js (App Router), TypeScript, Tailwind CSS, Zustand, dan pemrosesan Computer Vision lokal (`@mediapipe/tasks-vision`) untuk sesi foto Solo maupun kolaborasi Async LDR tanpa panggilan video.

**Live Production:** https://foto-kita-photobooth.vercel.app

## Fitur Utama

1. **Solo Photobooth Studio (`/studio`)**
   - Pemilih kamera WebRTC, mirror flip, timer 3/5/10 detik, mode Manual & Auto-Capture, suara shutter Web Audio API, upload galeri, dan Smart Retake per slot.
   - Preset filter warna real-time 60 FPS + slider kecerahan & kontras yang identik dengan hasil unduhan PNG 2x DPR (`object-cover` anti-gepeng).
   - Kontrol gestur lokal (`HandLandmarker`): mode `fotoKitaBlur` (Gaussian Blur real-time), Hands-Free Shutter 1,5 detik, navigasi Thumbs Up / Fist, serta 8 reaksi animasi bergaya FaceTime.
   - Editor pasca-foto: pemilih warna kustom/hex, gradasi, pola kertas yang bisa diganti warna, pola klub sepakbola (lengkap dengan lagu anthem), pola karakter & hero (dengan pengatur ukuran & jarak logo), caption + timestamp, dan stiker drag-and-drop.

2. **Async LDR Draft Mode (`/ldr`)**
   - Pemotretan terpisah waktu: Orang A memilih layout (4-Cut / 2x2 / 3-Cut) dan tema background, memotret dengan penghapus background lokal (`SelfieSegmenter` + edge feathering) atau mode Split Screen, lalu membagikan link `/ldr/join/[share_token]`, PIN 4 digit opsional, dan QR Code.
   - Orang B memotret dengan panduan **Ghost Pose Guide** langsung di dalam viewfinder kamera, mengatur zoom, posisi X/Y, flip, dan urutan layer depan/belakang.
   - Penyimpanan potongan PNG/WebP di bucket private `ldr-drafts` yang hanya diakses via Signed URL berdurasi pendek dan dibersihkan otomatis oleh cron harian `/api/cron/cleanup-drafts`.

3. **Akun, Riwayat Pengguna, Admin Dashboard & Langganan Pro**
   - **Guest (tanpa login):** Solo Booth dan gestur dasar, hasil ekspor menyertakan watermark halus "FotoKita".
   - **Free (Email + Konfirmasi / Google Identity Services):** Buat & gabung LDR Draft tema standar, masa simpan 3 hari, halaman `/account` untuk memantau atau menghapus draft sendiri, serta fitur lupa/reset kata sandi (`/reset-password`).
   - **Pro (Subscriber Mingguan / Bulanan):** Ekspor bersih tanpa watermark, akses seluruh aset `is_premium = true` (tema LDR eksklusif, katalog Pro, mode Background Bokeh), upload custom frame PNG & custom background sendiri, masa simpan draft 7 hari, serta ekspor **Live Moment (WebM & GIF)**.
   - **Pembayaran Fleksibel (`/pricing`):** Siap terhubung ke Midtrans Snap, Mayar, maupun Multi-QRIS Dinamis (injeksi nominal otomatis EMVCo) & transfer bank manual yang dikelola dari Admin.
   - **Admin (`/admin`):** Dilindungi server-side via `src/proxy.ts`, dilengkapi ringkasan metrik, manajemen aset `public-assets`, manajemen user & role (termasuk hapus akun dengan konfirmasi), verifikasi transaksi & metode pembayaran, serta analitik popularitas border/frame.

## Menjalankan di Lokal

1. Salin variabel environment contoh:
   ```bash
   cp .env.example .env.local
   ```
   *(Tanpa mengisi kunci Supabase atau payment gateway, mode lokal tetap berjalan penuh memakai penyimpanan terisolasi `.local-ldr-storage/` serta tombol simulasi **Mock Payment Success** di `/pricing`.)*

2. Instal dependensi dan jalankan server pengembangan:
   ```bash
   npm install
   npm run dev
   ```

3. Buka `http://localhost:3000`.

## Persiapan Database Supabase

1. Buat project di Supabase Dashboard.
2. Buka **SQL Editor** dan jalankan file migrasi secara berurutan:
   - `supabase/migrations/001_ldr_drafts.sql`
   - `supabase/migrations/002_auth_saas.sql`
   - `supabase/migrations/003_frame_analytics.sql`
3. Pada **Authentication -> Sign In / Providers**, aktifkan **Email** dan **Google**. Untuk Google Identity Services di domain sendiri, isi `NEXT_PUBLIC_GOOGLE_CLIENT_ID` dan pastikan Client ID yang sama terdaftar di provider Google Supabase.
4. Untuk tampilan email verifikasi berbahasa Indonesia, tempel isi `supabase/email-templates/confirm-signup.html` ke **Authentication -> Emails -> Templates -> Confirm signup** (membutuhkan Custom SMTP, misalnya Gmail App Password).

Panduan langkah demi langkah deploy lengkap tersedia di [`DEPLOY.md`](./DEPLOY.md), dan ringkasan produk bahasa Inggris tersedia di [`ABOUT.md`](./ABOUT.md).
