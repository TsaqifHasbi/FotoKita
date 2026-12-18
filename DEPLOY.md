# Panduan Lengkap Deploy FotoKita (Supabase + GitHub + Vercel Gratis)

Dokumen ini berisi panduan dari awal sampai akhir untuk menghubungkan **FotoKita** ke database **Supabase**, menguji di komputer lokal, mengunggah kode ke **GitHub**, hingga online gratis di **Vercel Hobby Plan**.

---

## Tahap 1: Menyiapkan Database, Storage, dan Auth di Supabase

1. **Buat Project Supabase Baru (Gratis)**
   - Buka `https://supabase.com` dan masuk ke dashboard.
   - Klik **New project**, pilih organisasi Anda, isi:
     - **Name:** `FotoKita`
     - **Database Password:** buat kata sandi kuat dan simpan
     - **Region:** `Southeast Asia (Singapore)`
   - Klik **Create new project** dan tunggu sekitar 1 sampai 2 menit hingga project aktif.

2. **Jalankan Migrasi SQL Database & Storage Bucket**
   - Di sidebar kiri Supabase, buka menu **SQL Editor** -> klik **New query**.
   - **Query Pertama:** buka file `supabase/migrations/001_ldr_drafts.sql`, salin seluruh isinya ke SQL Editor, lalu klik **Run**.
     - *Hasil:* membuat tabel dasar `profiles`, tabel `ldr_drafts`, index pencarian token, Row Level Security (RLS), dan private storage bucket `ldr-drafts` (maksimal 5 MB, khusus PNG/WebP).
   - Klik **New query** lagi untuk **Query Kedua:** buka file `supabase/migrations/002_auth_saas.sql`, salin seluruh isinya ke SQL Editor, lalu klik **Run**.
     - *Hasil:* melengkapi kolom langganan pada `profiles`, trigger otomatis pembuatan profil saat user baru daftar (`on_auth_user_created`), fungsi `private.is_admin()`, tabel `assets`, tabel `transactions`, RLS admin, serta public storage bucket `public-assets`.
   - Verifikasi cepat:
     - Buka menu **Table Editor**: pastikan tabel `profiles`, `ldr_drafts`, `assets`, dan `transactions` sudah muncul.
     - Buka menu **Storage**: pastikan bucket `ldr-drafts` (Private) dan `public-assets` (Public) sudah muncul.

3. **Atur Metode Login (Email & Opsional Google OAuth)**
   - Di sidebar kiri Supabase, buka **Authentication -> Sign In / Providers**:
     - **Email:** pastikan berstatus **Enabled**. *(Jika ingin user verifikasi lewat Gmail terlebih dahulu, biarkan **Confirm email** ON dan Anda dapat menyalin template Bahasa Indonesia dari `supabase/email-templates/confirm-signup.html` ke menu **Authentication -> Emails -> Confirm signup** di Supabase. Jika ingin user bisa langsung login seketika setelah daftar tanpa cek email, matikan opsi **Confirm email** lalu klik Save).*
     - **Google (Opsional):**
       - Jika belum ingin memakai tombol *Masuk dengan Google*, biarkan toggle **Google** dalam posisi **OFF**.
       - Jika ingin mengaktifkan Google Login:
         1. Buka `https://console.cloud.google.com`, buat/pilih project `FotoKita`.
         2. Buka **APIs & Services -> OAuth consent screen**, pilih **External**, isi nama aplikasi `FotoKita` serta email Anda, simpan, lalu klik **Publish App** pada menu Audience agar semua akun Google dapat login.
         3. Buka **Credentials -> + Create Credentials -> OAuth client ID**, pilih **Web application**.
         4. Pada **Authorized JavaScript origins**, tambahkan `http://localhost:3000` dan `https://foto-kita-photobooth.vercel.app` (tanpa path dan tanpa `/` di akhir).
         5. Pada **Authorized redirect URIs**, klik **+ Add URI** dan masukkan Callback URL dari halaman Google Provider Supabase Anda:
            `https://<PROJECT_ID_SUPABASE>.supabase.co/auth/v1/callback`
         6. Klik **Create**, lalu salin **Client ID** dan **Client Secret** ke halaman Provider Google di Supabase dan klik **Save**. Isi juga `NEXT_PUBLIC_GOOGLE_CLIENT_ID` dengan Client ID yang sama di `.env.local` dan Vercel agar tombol Google memakai Google Identity Services, sehingga popup login menyebut domain FotoKita, bukan `<PROJECT_ID>.supabase.co`. Pastikan Client ID itu tercantum di kolom **Client IDs** pada Provider Google Supabase.

4. **Ambil URL dan API Keys Supabase**
   - Buka **Project Settings** (ikon roda gigi di kiri bawah):
     - **Project URL (`NEXT_PUBLIC_SUPABASE_URL`):** lihat di menu **Data API** (atau format `https://<PROJECT_ID>.supabase.co` **tanpa** akhiran `/rest/v1/`).
     - **Publishable / Anon Key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`):** buka menu **API Keys**, salin **Publishable key** (`sb_publishable_...`) atau tab Legacy **`anon` `public`**.
     - **Secret / Service Role Key (`SUPABASE_SERVICE_ROLE_KEY`):** masih di menu **API Keys**, salin **Secret key** (`sb_secret_...`) atau tab Legacy **`service_role`**.

---

## Tahap 2: Menghubungkan & Menguji Supabase di Komputer Lokal

1. **Siapkan File `.env.local`**
   - Di folder proyek `d:\ProjectsWeb\fotokita`, buat/buka file `.env.local` (file ini aman karena sudah diabaikan otomatis oleh `.gitignore` sehingga tidak ikut ter-upload ke GitHub).
   - Pastikan format isinya seperti berikut (tanpa `/rest/v1/` pada URL):
     ```env
     NEXT_PUBLIC_SUPABASE_URL=https://<PROJECT_ID>.supabase.co
     NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxxxxxxxxxxx
     SUPABASE_SERVICE_ROLE_KEY=sb_secret_xxxxxxxxxxxxxxxxx

     ADMIN_EMAILS=email-admin-anda@gmail.com

     MIDTRANS_SERVER_KEY=
     MIDTRANS_CLIENT_KEY=
     MIDTRANS_IS_PRODUCTION=false

     MAYAR_API_KEY=
     MAYAR_WEBHOOK_SECRET=

     CRON_SECRET=<STRING_ACAK_MINIMAL_32_KARAKTER>
     LDR_SIGNING_SECRET=<STRING_ACAK_MINIMAL_32_KARAKTER>
     ```
   - *(Untuk workspace Anda saat ini, nilai asli project Supabase Anda sudah terpasang siap pakai di dalam file `.env.local`).*

2. **Restart Server Lokal untuk Mengetes Koneksi DB**
   - Jika `npm run dev` sedang berjalan, hentikan dengan `Ctrl + C`, lalu jalankan kembali:
     ```powershell
     npm run dev
     ```
   - Buka `http://localhost:3000/login`, daftar menggunakan email yang tertulis pada `ADMIN_EMAILS`, dan pastikan badge **Admin** muncul di pojok kanan atas.

---

## Tahap 3: Push Kode Terbaru ke GitHub

Pastikan jangan pernah menaruh secret key asli di dalam `.env.example` atau `DEPLOY.md`. Setiap kali Anda ingin menyimpan kode terbaru ke repository GitHub `https://github.com/TsaqifHasbi/FotoKita.git`:

1. **Jika folder belum terhubung ke Git sama sekali:**
   ```powershell
   git init
   git add .
   git commit -m "Release FotoKita production ready"
   git branch -M main
   git remote add origin https://github.com/TsaqifHasbi/FotoKita.git
   git push -u origin main
   ```

2. **Jika folder sudah terhubung ke Git (untuk push perubahan terbaru):**
   ```powershell
   git status
   git add .
   git commit -m "Update fitur dan persiapan deploy Vercel"
   git push
   ```

---

## Tahap 4: Deploy Gratis di Vercel (Hobby Plan)

1. **Buka Dashboard Import Vercel**
   - Buka `https://vercel.com/new` dan login memakai **Continue with GitHub** (paket **Hobby** gratis selamanya tanpa biaya bulanan).
   - Cari repository **`TsaqifHasbi/FotoKita`**, lalu klik **Import**.
   - *(Jika repo belum terlihat, klik **Adjust GitHub App Permissions** di halaman tersebut, beri akses ke repo `FotoKita`, lalu kembali ke Vercel).*

2. **Periksa Pengaturan Build**
   - **Framework Preset:** `Next.js` (terdeteksi otomatis)
   - **Root Directory:** `./`
   - Biarkan Build Command dan Output Directory sesuai bawaan. **Jangan klik Deploy dulu.**

3. **Masukkan Environment Variables**
   - Buka panel **Environment Variables**.
   - Buka file `.env.local` di komputer Anda, blok dan *copy* 7 variabel wajib berikut:
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
     - `SUPABASE_SERVICE_ROLE_KEY`
     - `ADMIN_EMAILS`
     - `CRON_SECRET`
     - `LDR_SIGNING_SECRET`
     - `NEXT_PUBLIC_GOOGLE_CLIENT_ID`
   - Klik pada kotak **Key** baris pertama di Vercel lalu tekan **`Ctrl + V`**. Vercel otomatis memisahkan seluruh baris `KEY=VALUE` ke kolomnya masing-masing untuk environment *Production*, *Preview*, dan *Development*.

4. **Jalankan Deploy**
   - Klik tombol **Deploy**.
   - Tunggu proses build sekitar 1 sampai 2 menit hingga selesai dan muncul domain publik aplikasi Anda (`https://foto-kita-photobooth.vercel.app`).
   - Vercel juga otomatis mengaktifkan jadwal Cron harian (`0 3 * * *` dari `vercel.json`) ke endpoint `/api/cron/cleanup-drafts` untuk membersihkan draft LDR yang sudah kedaluwarsa.

---

## Tahap 5: Konfigurasi Akhir Setelah Mendapat Domain Vercel (Wajib)

Agar fitur login, register, dan redirect OAuth bekerja di domain publik Vercel (bukan mengarah balik ke `localhost:3000`):

1. **Atur URL Configuration di Supabase**
   - Buka dashboard **Supabase -> Authentication -> URL Configuration**.
   - Ubah **Site URL** menjadi URL Vercel Anda (tanpa garis miring di akhir):
     `https://foto-kita-photobooth.vercel.app`
   - Pada bagian **Redirect URLs**, klik **Add URL** lalu masukkan:
     `https://foto-kita-photobooth.vercel.app/api/auth/callback`
   - *(Opsional: Anda juga boleh menambahkan `http://localhost:3000/api/auth/callback` di daftar Redirect URLs agar login dari laptop tetap bisa dipakai bersamaan).*
   - Klik **Save changes**.

2. **Login Pertama Sebagai Admin di Web Production**
   - Buka `https://foto-kita-photobooth.vercel.app/login`.
   - Daftar atau masuk memakai email yang terdaftar pada `ADMIN_EMAILS`.
   - Verifikasi:
     - Badge **Admin** muncul di navbar atas.
     - Halaman `/admin` dapat dibuka untuk melihat metrik user, mengunggah frame/background/stiker ke bucket `public-assets`, dan mengubah role user lain menjadi `pro` / `free` / `admin`.
     - Di halaman `/studio`, tombol khusus admin **Isi foto demo** muncul dan berfungsi.

---

## Tahap 6: Opsional Payment Gateway & Cara Update Web Selanjutnya

### A. Mengaktifkan Pembayaran Otomatis QRIS / E-Wallet (Opsional)
Tanpa payment gateway pun web tetap berjalan penuh dan Anda bisa mengaktifkan status **Pro** user secara manual dari halaman `/admin`. Jika suatu saat ingin mengaktifkan checkout otomatis:
- **Midtrans Snap:** isi `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, dan `MIDTRANS_IS_PRODUCTION` di **Vercel -> Settings -> Environment Variables**, lalu arahkan Payment Notification URL di dashboard Midtrans ke `https://foto-kita-photobooth.vercel.app/api/webhooks/payment`.
- **Mayar:** isi `MAYAR_API_KEY` dan `MAYAR_WEBHOOK_SECRET` di Vercel, lalu arahkan Webhook URL di dashboard Mayar ke `https://foto-kita-photobooth.vercel.app/api/webhooks/payment`.
- Setelah menambah/mengubah Environment Variables di Vercel, buka tab **Deployments** -> klik titik tiga pada deployment paling atas -> pilih **Redeploy** agar variabel baru aktif.

### B. Cara Update Fitur / Tampilan Setelah Web Online
Setiap kali ada perubahan kode di komputer Anda, cukup jalankan:
```powershell
git add .
git commit -m "Deskripsi perubahan"
git push
```
Vercel akan otomatis mendeteksi push baru di branch `main` GitHub dan men-deploy pembaruannya dalam 1 sampai 2 menit tanpa langkah tambahan.
