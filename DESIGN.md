# FotoKita Design Direction

Reading this as: photobooth web dan studio LDR async untuk pasangan beda kota, sahabat, dan kreator solo di Indonesia, dalam gaya editorial lembar kontak kertas foto (photo-paper contact sheet), dial ENERGY 2 / RHYTHM 3 / MOTION 1.

Dial: ENERGY 2 / RHYTHM 3 / MOTION 1

## Identity & Audience
FotoKita adalah ruang cetak foto strip di browser tanpa iklan. Seluruh antarmuka publik, akun, pembayaran, admin, maupun ruang kamera (`/studio`, `/ldr/create`, `/ldr/join`) memakai permukaan kertas foto matte (`#F6F7F9`) serta panel kertas strip putih (`#FFFFFF`) agar tema konsisten di seluruh aplikasi. Hanya kotak pratinjau kamera (viewfinder) yang memakai bingkai latar gelap (`#090D16` / `#020617`) supaya eksposur dan warna filter wajah tetap terbaca akurat.

## Identity Motif (Photo-Strip Contact Sheet)
- Cetakan strip foto fisik berbingkai kertas putih tegas (`rounded-md` pada spesimen cetakan strip) lengkap dengan stempel tanggal dan kode rute kota (`16.12.2026 · JKT / TYO`).
- Tabel lembar kontak (contact sheet) bergaris pisah `1px` dengan penomoran bingkai (`01` sampai `04`) serta ukuran piksel ekspor nyata (`1200 x 3600 px`).

## Palette & Contrast (Verified via WCAG AA Script)
- Kertas halaman terang: `#F6F7F9` dan kertas panel/strip `#FFFFFF`
- Tinta judul utama: `#0F172A` di atas `#FFFFFF` (17.85:1) dan di atas `#F6F7F9` (16.65:1)
- Tinta isi utama: `#334155` di atas `#FFFFFF` (10.35:1) dan di atas `#F6F7F9` (9.66:1)
- Tinta metadata sekunder: `#475569` di atas `#FFFFFF` (7.58:1) dan di atas `#F6F7F9` (7.07:1)
- Garis batas kontrol interaktif (non-text contrast >= 3:1): `#64748B` di atas `#FFFFFF` (4.76:1) dan di atas `#F6F7F9` (4.44:1), atau `#475569` (7.07:1)
- Aksen tunggal terfokus: `#0369A1` dengan teks `#FFFFFF` (5.93:1) atau `#075985` di atas `#FFFFFF` (7.56:1)
- Ruang studio gelap: `#090D16` dan `#111827` dengan teks `#E2E8F0` (14.39:1) dan `#CBD5E1` (11.95:1)
- Penanda status semantik (selalu disertai teks label): Aktif/Paid `#065F46` pada `#D1FAE5` (6.78:1), Pending `#78350F` pada `#FEF3C7` (8.15:1), Error/Expired `#991B1B` pada `#FEE2E2` (6.80:1)

## Typography
- Font utama: `Plus Jakarta Sans`, dipilih karena proporsi huruf terbuka dan keterbacaan tinggi pada teks antarmuka bahasa Indonesia dari ukuran metadata cetak (`12px`) hingga tajuk editorial (`48px`).
- Angka spesifikasi resolusi, jarak kilometer, dan nomor langkah menggunakan `tabular-nums` agar sejajar saat dibandingkan.
- Monospace kecil (`12px`) hanya dipakai untuk stempel cetak: nomor bingkai, kode kota, dan ukuran piksel, meniru cap tanggal pada kertas photobooth. Tidak pernah untuk judul.
- Tanpa eyebrow huruf kapital berjarak lebar (`tracking-widest`) dan tanpa gradasi warna pada judul.

## Written Decisions & Conflict Record (R-31, R-37)
- Catatan R-37: Arahan awal pra-antislop sempat memakai grid kertas grafik biru, kapsul mengambang di seluruh elemen, orb blur radial, dan teks H1 bergradasi biru-ungu; menyusul kritik langsung pemilik produk terhadap tampilan slop di `localhost:3000`, seluruh dekorasi generik tersebut dihapus dan diganti gaya lembar kontak kertas foto yang spesifik produk.
- Warna dibatasi pada kertas netral `#F6F7F9`/`#FFFFFF`, tinta slate gelap, dan satu aksen biru tua `#0369A1` agar warna kulit serta preset filter foto tidak terdistraksi warna UI.
- Irama komposisi (`RHYTHM 3`) divariasikan antar seksi beranda: Hero dua kolom dengan peta rute + spesimen strip fisik, Cara Kerja berupa buku alur asimetris 4 baris tanpa kartu, Layouts berupa rak skala proporsional dengan `4-Cut Classic` sebagai format unggulan, Template berupa katalog lembar kontak yang bisa difilter per kategori, dan FAQ berupa belah dua kolom bergaris tipis.
- Hierarki radius dibedakan menurut fungsi benda: `6px` (`rounded-md`) untuk spesimen kertas foto cetak dan label status, `12px` (`rounded-xl`) untuk tombol, tab, serta kolom input, dan `16px` (`rounded-2xl`) untuk bingkai panggung interaktif.
- Bayangan elevasi hanya diberikan pada benda cetak utama di layar (spesimen strip Hero, pratinjau kanvas hasil di editor, serta popover `Pengaturan` mengambang saat dibuka), sedangkan panel kontrol duduk rata di atas kertas dengan garis batas tegas `1px`.
- Kontrol kamera, filter live, gestur, dan penyelarasan pose LDR dikonsolidasikan ke dalam satu tombol `Pengaturan` yang membuka popover non-pemblokir (`StudioPopover`), sehingga layar utama ruang kamera tetap lapang dan pas di atas lipatan layar laptop tanpa menutup pratinjau kamera.
- Ikon dibatasi hanya pada penanda fungsional (kamera untuk merek/rana, menu navigasi, chevron akordeon, perisai admin); seluruh ikon dekoratif generik seperti `Sparkles` dan emoji pada teks antarmuka dihapus.
- Gerak (`MOTION 1`) hanya melayani umpan balik klik, hover ringan, dan pergantian rute kota tanpa animasi mengambang atau berdenyut tanpa henti (`repeat: Infinity`), serta berhenti penuh saat `prefers-reduced-motion: reduce`.
