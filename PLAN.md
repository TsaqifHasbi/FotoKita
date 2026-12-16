# FotoKita — Plan Arsitektur (Tahap 1)

Web photobooth modern (Next.js App Router · TypeScript · Tailwind CSS v4 · Framer Motion · Zustand · Lucide React · `@mediapipe/tasks-vision`).

## 1. Roadmap

- **Tahap 1 (dikerjakan sekarang)**: Landing page pastel-airy tanpa iklan, Core Photobooth Studio `/studio` (Dark Studio Mode), Live Filter Studio yang konsisten antara preview & PNG, Post-photo Editor (frame warna/gradient/pattern, custom frame PNG, caption + timestamp, stiker SVG drag/resize/rotate/delete), LDR Draft Starter `/ldr/create`, dan porting penuh modul Python `fotoKitaBlur` ke TypeScript (`src/lib/vision/`).
- **Tahap 2 (ekstensi mendatang)**: Room LDR asinkron `/ldr/[roomCode]`, penyimpanan draft lintas perangkat.

## 2. Struktur Folder

```text
fotokita/
├── PLAN.md
├── public/
│   ├── models/hand_landmarker.task      # MediaPipe HandLandmarker (float16)
│   └── wasm/                            # WASM MediaPipe Tasks Vision (lokal)
└── src/
    ├── app/
    │   ├── globals.css                  # Tailwind v4, grid pastel, token Dark Studio
    │   ├── layout.tsx
    │   ├── page.tsx                     # Landing
    │   ├── studio/page.tsx              # Studio (Dark Studio Mode)
    │   └── ldr/create/page.tsx          # LDR Draft Starter
    ├── components/
    │   ├── landing/ (FloatingNavbar, HeroSection, HowItWorksSection,
    │   │            LayoutsGallery, TemplatesShowcase, FaqAccordion)
    │   └── studio/  (StudioClient, CameraStage, CaptureControls,
    │                GestureMagicPanel, FilterBar, SlotTray, PostPhotoEditor)
    ├── hooks/
    │   ├── useCameraStream.ts           # enumerateDevices, getUserMedia, cleanup track.stop()
    │   └── useStudioLoop.ts             # rAF 60 FPS: render preview + inferensi MediaPipe
    ├── lib/
    │   ├── audio/shutterSound.ts        # Web Audio API (shutter + tick), mute, close()
    │   ├── canvas/
    │   │   ├── cropMath.ts              # object-cover crop (anti gepeng)
    │   │   ├── layouts.ts               # spesifikasi 5 layout (slot, ukuran 1x)
    │   │   ├── framePresets.ts          # warna, gradient, pattern frame
    │   │   ├── photoInput.ts            # upload galeri + foto demo
    │   │   ├── filters.ts               # 9 preset + brightness/contrast
    │   │   ├── gaussianBlur.ts          # blur setara cv2.GaussianBlur 51x51
    │   │   ├── renderPipeline.ts        # renderProcessedFrame (satu sumber kebenaran)
    │   │   └── stripComposer.ts         # komposisi strip + export 2x DPR
    │   ├── stickers/stickerCatalog.ts   # 12 stiker SVG
    │   └── vision/
    │       ├── handGesture.ts           # port fotoKitaBlur
    │       └── handLandmarkerService.ts # lifecycle HandLandmarker
    ├── store/
    │   ├── usePhotoboothStore.ts        # Zustand (state studio)
    │   └── useTelemetryStore.ts         # status CV (gestur, delegate, progress)
    └── types/photobooth.ts
```

## 3. Canvas Rendering Pipeline

Satu fungsi murni `renderProcessedFrame(ctx, source, rect, opts)` dipakai oleh **tiga** konsumen agar hasil 100% konsisten:

1. **Live preview 60 FPS** (`CameraStage`, loop `requestAnimationFrame`).
2. **Preview strip** di editor (skala 1x).
3. **Export PNG HD** (`stripComposer`, skala `DPR = 2`, mis. 4-Cut = 1200×3600 px).

```text
<video> / <img>  ──►  computeObjectCoverSourceRect(src, dest)   # crop proporsional
                 ──►  clip(dest) + mirror flip (opsional)
                 ──►  blurAmount > 0 ? strongGaussianBlur : drawImage
                 ──►  ctx.filter: brightness/contrast/saturate/sepia/grayscale/hue
                 ──►  overlay tonal (bloom, warm wash, matte lift, vignette, grain)
```

- **object-cover**: `sx, sy, sw, sh` dihitung dari rasio sumber vs tujuan, tidak pernah meregangkan gambar.
- **Blur setara OpenCV 51×51**: kernel 51 → σ ≈ 0.3·((51−1)·0.5−1)+0.8 = 8.3 px pada resolusi 640 px. Radius dinormalisasi terhadap lebar tujuan sehingga preview dan export identik. Dirender pada buffer offscreen berukuran kecil (±1/3) dengan padding replikasi tepi (`BORDER_REPLICATE`) lalu `ctx.filter = blur()`, sehingga cepat (<1 ms) dan tanpa halo gelap di tepi. Slider intensitas menskalakan σ.
- **Transisi halus**: nilai blur aktual di-lerp ke target tiap frame (`current += (target-current)*k`).
- **Slot semi non-destruktif**: slot menyimpan foto mentah (`rawDataUrl`), `isMirrored`, dan `capturedBlurAmount` (blur saat shutter ditekan dengan gestur Peace). Filter & brightness/contrast diterapkan saat render sehingga dapat diubah kapan saja, dan blur tertangkap ikut ter-render pada preview & export.
- **Export**: `stripComposer.renderStrip(canvas, opts, scale)` → `toBlob('image/png')` pada `scale = 2`.

## 4. Modul Computer Vision (`src/lib/vision/`)

**`handGesture.ts`** — port murni dari Python `fotoKitaBlur` (landmark ternormalisasi, y ke bawah):

| Fungsi | Aturan |
|---|---|
| `isFingerExtended(lm, tip, pip, mcp)` | `lm[tip].y < lm[pip].y` |
| `isThumbExtended(lm)` | `abs(tip.x - mcp.x) > abs(ip.x - mcp.x)` (4, 3, 2) |
| `isPeaceGesture(lm)` | telunjuk & tengah tegak; manis, kelingking, jempol terlipat |
| `isOpenPalm(lm)` | 4 jari + jempol tegak |
| `isThumbsUp(lm)` | jempol menunjuk ke atas, 4 jari terlipat |
| `isFist(lm)` | semua jari + jempol terlipat |
| `drawHandLandmarks(ctx, lm, w, h)` | 21 titik + garis kerangka (`HAND_CONNECTIONS`) |

Ditambah `mirrorLandmarks` (overlay saat mirror) dan `analyzeHandsFrame` (hingga 2 tangan).

**`handLandmarkerService.ts`** — `HandLandmarker.createFromOptions` dengan `runningMode: "VIDEO"`, `numHands: 2`, model `/models/hand_landmarker.task`, delegate **GPU** dengan fallback **CPU**; timestamp monoton; `disposeHandLandmarker()` memanggil `.close()`.

**State machine gestur** (di `useStudioLoop`):
- *Mode FotoKitaBlur*: Peace aktif (dengan sedikit histeresis frame) → target blur = intensitas slider; lepas → 0.
- *Mode Hands-Free Shutter*: Peace ditahan 1,5 dtk → mulai countdown (progress ring).
- *Gestur tambahan (toggle)*: Thumbs Up (tahan ±0,8 dtk) → slot berikutnya; Fist → batal countdown.
- Jika foto dijepret saat Peace ditahan (mode blur), blur saat itu direkam ke slot.

## 5. Anti Memory-Leak

- `useCameraStream`: stop semua `MediaStreamTrack`, `video.srcObject = null`, guard pembatalan async (React StrictMode).
- `useStudioLoop`: `cancelAnimationFrame`, `disposeHandLandmarker()`.
- `shutterSound`: `AudioContext.close()` saat unmount.

## 6. Verifikasi

`npm run typecheck`, `npm run build`, lalu pengecekan browser (landing, `/ldr/create`, `/studio`) tanpa console error.

---

## 7. Tahap 2 — Async LDR Draft Mode (`/ldr`)

### Skema Database & Private Storage (`supabase/migrations/001_ldr_drafts.sql`)
- Tabel `public.ldr_drafts` menyimpan `id` (UUID), `share_token` (21 karakter CSPRNG unik & terindeks), `pin_hash` (scrypt + salt, opsional PIN 4 digit), `creator_user_id` (nullable FK `profiles`), `layout_type` (`4-cut` | `2x2-grid` | `3-cut`), `capture_mode` (`cutout` | `split`), `theme_bg_id`, `custom_bg_path`, `filter_preset`, `status` (`waiting_partner` | `completed` | `expired`), `creator_slots` & `partner_slots` (JSONB path private storage + `scale`, `x`, `y`, `flip`, `layerOrder`, `blurAmount`, `bokehAmount`), `editor_state`, serta `expires_at` (default 72 jam).
- Seluruh potongan PNG/WebP transparan disimpan di bucket **Private** `ldr-drafts` (maks. 5 MB, validasi MIME + *magic bytes* di server) dan hanya diakses via **Signed URL** berdurasi pendek (15 menit) dari Next.js Route Handlers (`/api/ldr/*`). Tersedia fallback penyimpanan private lokal bertanda tangan HMAC (`.local-ldr-storage/`) untuk pengembangan lokal tanpa kredensial cloud.

### Computer Vision Lokal & Compositing
- **Real-Time Background Removal (`src/lib/vision/selfieSegmenterService.ts`)**: Menggunakan `@mediapipe/tasks-vision` `ImageSegmenter` dengan model lokal `/models/selfie_segmenter.tflite` (`runningMode: "VIDEO"`, GPU delegate + fallback CPU), *smoothstep alpha matting*, dan *Gaussian edge feathering* di Canvas 2D, ditambah opsi toggle **Split Screen** biasa.
- **Integrasi `fotoKitaBlur`**: Mendukung gestur Peace ✌️ untuk **Background Bokeh**, **Blur Layar Penuh**, maupun **Hands-Free Shutter (1,5 dtk)**.
- **Ghost Pose Guide (`/ldr/join/[share_token]`)**: Menampilkan potongan Orang A secara real-time di dalam live Canvas viewfinder Orang B di atas tema background yang sama, lengkap dengan kontrol **Scale (Zoom)**, **Posisi X/Y**, **Flip**, dan **Layer Order (Depan/Belakang)**.
- **Unified Compositor & Auto-Cleanup**: Menggabungkan Orang A + Orang B + Tema Background + *global unified color grading* + frame/caption/stiker SVG di Final Studio Editor. Cron harian `/api/cron/cleanup-drafts` (`vercel.json`, dilindungi `CRON_SECRET`) membersihkan file storage & record yang melewati `expires_at`.
